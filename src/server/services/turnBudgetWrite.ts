import { mouvementEnSelle } from "@/src/core/rules/combatsParticuliers";
import "server-only";
import { poserDernierPas } from "@/src/core/rules/dernierPas";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { ceQueDonnentSesEffets } from "@/src/core/rules/effetsDuPnj";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { EMPTY_TURN_USAGE, limitAllows, recordUse, turnStamp, zTurnUsage, type TurnUsage } from "@/src/core/rules/rollWindow";
import { actionPrise, attaquesOuvertesParLeBonus, budgetForTurn, interagirAvecUnObjet, ONCE_ACTION_LIMITEE, ONCE_MAGIE, grantTurnBudget, ownTurnStamp, spendLightExtraAttack, spendMovement, spendTurnBudget, type TurnBudget, type TurnSpend } from "@/src/core/rules/turnBudget";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { depenserGeste, suiteDuTour, type CoutDuGeste } from "@/src/core/rules/tourSolo";
import { enActionBonus, jouerActionCommune, payerSeCacher, type ActionCommune } from "@/src/core/rules/actionsCommunes";
import { poserPret, type ActionPrepareeKind, type Declencheur } from "@/src/core/rules/actionPreparee";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { estObjetDeSort, vitesseDeLObjetDeSort } from "@/src/core/rules/targeting";
import { distance } from "@/src/core/rules/geometry";
import { briseurDeHordesPermis, depenserBriseurDeHordes } from "@/src/core/rules/rodeur";
import { interditParEtats, nomDEtat, profilDEtats, type BriquesDEffet, type DefinitionsDEtats } from "@/src/core/rules/etats";
import { ONCE_PREMIERE_ATTAQUE } from "@/src/core/rules/barbare";
import { garderLaVitesseDAura, vitesseDAuraGardee } from "@/src/core/rules/auras";
import { pasSurLeDemiDeplacement, poserDemiDeplacement } from "@/src/core/rules/vengeurImplacable";
import { offrirLeRetour, retourLibre, sansLeRetour } from "@/src/core/rules/clignotement";
import { attaqueOfferte, attaqueOfferteJouee } from "@/src/core/rules/attaqueOfferte";
import { attaqueEnBonusApresUnSort, attaqueEnBonusPendantLaConcentration, frappeAgileJouee, frappeAgileOfferte, ONCE_SORT_D_ACTION } from "@/src/core/rules/collegesDuBarde";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { finirApresUneAction } from "@/src/server/services/effectExpiry";

type TypedClient = SupabaseClient<Database>;
const etatsDe = (row: { conditions: unknown }): string[] => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);

/** V4-130 : dater des usages du tour de la date de SON tour (`ownTurnStamp`) : la fin du tour les relit à cette date. */
export function daterDuTour(once: TurnUsage["once"], cles: readonly string[], stampDeSonTour: string): TurnUsage["once"] {
  const suite = { ...once };
  for (const cle of cles) suite[cle] = stampDeSonTour;
  return suite;
}

/** Ce que les états d'une ligne interdisent (V4-105, D8) : le nom de l'état, en clair ; « un effet » pour un effet qui dure. */
export type Interdit = { interdit?: string };

/** V4-124 : `definitions`, les états du ruleset (leur fiche, `definitionsDEtats.ts`) ; le SRD sans elles. */
export function etatsDeLaLigne(row: CombatParticipantRow, effets?: readonly BriquesDEffet[], definitions?: DefinitionsDEtats) {
  const cles = Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : [];
  return profilDEtats({ conditions: cles.map((key) => ({ key, sourceId: null })), ...(effets ? { effets } : {}), ...(definitions ? { definitions } : {}) });
}

/** Le nom d'une origine d'interdit, pour le journal (V4-124 : d'après les définitions du profil qui l'a rendue). */
export function nomDeLInterdit(origine: string, definitions?: DefinitionsDEtats): string {
  return origine === "effect" ? "un effet" : nomDEtat(origine, definitions);
}

/**
 * V3.1-165 (ADR 0076) — compter l'économie d'action d'un participant en
 * combat : lire son compte de tour, dépenser (et accorder), réécrire. Hors
 * combat (pas de combat en cours, ou l'acteur n'y est pas), rien n'est compté
 * et `null` revient. Jamais bloquant (ADR 0029) : `over` le dit, l'appelant
 * l'affiche. Le MJ écrit la ligne ; une joueuse, par changement signé (ADR 0041).
 */
export async function spendTurnBudgetFor(
  supabase: TypedClient,
  params: {
    campaignId: string;
    actor: { entityId: string } | { participantId: string };
    kind: TurnSpend;
    attacksPerAction: number;
    grants?: readonly { kind: "action" | "bonus" | "movement"; amount: number; notMagic?: boolean }[];
    /** Une activation limitée (« une fois par tour ») : son usage est daté du tour en cours, dans la même écriture. */
    limitKey?: string;
    /** Propriété Légère : `weapon`, une attaque faite avec une arme Légère (elle ouvre l'attaque en plus) ; `extra`, cette attaque en plus (une action Bonus, `kind` ignoré). */
    light?: "weapon" | "extra";
    /** V4-130 : des usages du tour à dater de SON tour (la Rage prolongée, entrée). Une attaque y date d'elle-même `attaque:premiere`. */
    once?: readonly string[];
    /** V4-130 : les briques des effets qui durent du personnage (la Rage interdit la Magie), en plus des états de sa ligne. */
    effets?: readonly BriquesDEffet[];
    callerIsGm: boolean;
    /** V4-133 (ADR 0161) : l'appelant, pour faire tomber les effets qui finissent quand on entreprend une action. */
    callerId?: string;
    /** Les effets que ce geste vient de poser, gardés (`clé/effet`). */
    epargner?: readonly string[];
    /**
     * V4-173 : une attaque d'arme contre `cible` (l'id de sa ligne), retenue comme cible initiale d'un Briseur de
     * hordes ; `demande` : cette attaque EST le Briseur de hordes (esquisse 2A), gratuite si la règle le permet.
     * `distanceDe` : de la ligne d'une cible initiale à celle-ci, en mètres (`null` sans plan).
     */
    horde?: { cible: string; demande: boolean; aLOption: boolean; distanceDe: (initiale: string) => number | null };
    /** V4-197 (Magie de guerre) : une attaque d'arme qui se paie par l'action Bonus après un sort d'une action ce tour. */
    apresUnSort?: boolean;
    /** V4-197 (Magie de guerre) : ce geste est un sort d'une action ; le tour le date. */
    sortDAction?: boolean;
    /** V4-197 (Magie de guerre améliorée) : un sort qui prend deux attaques de l'action Attaque. */
    attaques?: number;
    /** V4-197 (Maître télékinétique) : concentré sur un sort qui l'accorde, l'attaque se paie par l'action Bonus, l'action épuisée. */
    pendantLaConcentration?: boolean;
    /** V4-247 (Vif carquois) : avec `pendantLaConcentration`, l'action Bonus paie ce nombre d'attaques. */
    attaquesParBonus?: number;
    /** V4-197 (Frappes agiles) : une frappe à mains nues, gratuite si une Inspiration bardique l'a offerte ce tour. */
    frappeAgile?: boolean;
    /**
     * V4-195 (Hâte) : le porteur a une action en plus limitée à chaque tour (une attaque, Foncer, Se désengager, Se
     * cacher, Utiliser) ; une fois l'action dépensée, une attaque ou une action la prend, une fois par tour (datée).
     */
    actionLimitee?: boolean;
  },
): Promise<({ over: boolean; budget: TurnBudget; hordeBreaker?: boolean; /** V4-195 : l'action en plus de Hâte a payé ce geste. */ actionLimitee?: true } & Interdit) | null> {
  const aDater = [
    ...(params.once ?? []),
    ...(params.kind === "attack" || params.light === "extra" ? [ONCE_PREMIERE_ATTAQUE] : []),
    ...(params.kind === "magic" ? [ONCE_MAGIE] : []),
    ...(params.sortDAction ? [ONCE_SORT_D_ACTION] : []),
  ];
  let parLaHate = false;
  let offerteJouee = false;
  const r = await updateTurnBudgetFor(
    supabase,
    params,
    (initial, ctx) => {
      // V4-105 (D8) : un état interdit ce geste (Neutralisé : ni action, ni action Bonus). Rien n'est dépensé ; signalé, le MJ tranche.
      const interdit = interditParEtats(ctx.profil, params.light === "extra" ? "bonus" : params.kind, initial);
      if (interdit) return { budget: initial, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
      let budget = initial;
      for (const g of params.grants ?? []) budget = grantTurnBudget(budget, g);
      if (params.light === "extra") return spendLightExtraAttack(budget);
      // V4-197 (Frappes agiles) : la frappe offerte par l'Inspiration dépensée fait partie de ce geste ; rien ne se paie.
      if (params.frappeAgile && frappeAgileOfferte(ctx.once, ctx.ownStamp)) return { budget, over: false };
      // V4-197 (Prêtre de guerre) : l'attaque qu'une activation a offerte ce tour ne coûte rien, une fois.
      if (params.kind === "attack" && params.light === undefined && attaqueOfferte(ctx.once, ctx.ownStamp)) {
        offerteJouee = true;
        return { budget, over: false };
      }
      const h = params.horde;
      if (h?.demande) {
        const permis = briseurDeHordesPermis({ aLOption: h.aLOption, budget, cible: h.cible, distanceM: budget.derniereCible ? h.distanceDe(budget.derniereCible) : null });
        if (permis) return { budget: depenserBriseurDeHordes(budget, h.cible), over: false, hordeBreaker: true };
      }
      // V4-197 (Magie de guerre) : l'attaque d'arme se paie par l'action Bonus après un sort d'une action.
      const kind =
        params.kind === "attack" && ((params.apresUnSort && attaqueEnBonusApresUnSort(budget, ctx.once, ctx.ownStamp)) || (params.pendantLaConcentration && attaqueEnBonusPendantLaConcentration(budget))) ? "bonus" : params.kind;
      const r0 = spendTurnBudget(budget, kind, params.attacksPerAction, { lightWeapon: params.light === "weapon", ...(params.attaques ? { attaques: params.attaques } : {}) });
      // V4-247 (Vif carquois) : l'action Bonus qui paie l'attaque en ouvre d'autres.
      const r = kind === "bonus" && params.kind === "attack" && (params.attaquesParBonus ?? 1) > 1 && !r0.over ? { ...r0, budget: attaquesOuvertesParLeBonus(r0.budget, params.attaquesParBonus!) } : r0;
      // V4-195 (Hâte) : l'action épuisée, l'action en plus limitée paie une seule attaque ou une action (pas la Magie).
      if (r.over && params.actionLimitee && params.light === undefined && (kind === "attack" || kind === "action") && ctx.once[ONCE_ACTION_LIMITEE] !== ctx.ownStamp) {
        parLaHate = true;
        return { budget: { ...budget, attacks: 0, ...(h ? { derniereCible: h.cible } : {}) }, over: false };
      }
      return h ? { ...r, budget: { ...r.budget, derniereCible: h.cible }, ...(h.demande ? { hordeBreaker: false } : {}) } : r;
    },
    params.limitKey,
    aDater.length > 0 || params.frappeAgile || params.actionLimitee || params.kind === "attack"
      ? (once, stampDeSonTour) => {
          const aDaterIci = [...aDater, ...(parLaHate ? [ONCE_ACTION_LIMITEE] : [])];
          const datee = aDaterIci.length > 0 ? daterDuTour(once, aDaterIci, stampDeSonTour) : once;
          const apresOfferte = offerteJouee ? attaqueOfferteJouee(datee, stampDeSonTour) : datee;
          return params.frappeAgile ? frappeAgileJouee(apresOfferte, stampDeSonTour) : apresOfferte;
        }
      : undefined,
  );
  return r && parLaHate ? { ...r, actionLimitee: true as const } : r;
}

/**
 * V4-66 — une action commune (Esquiver, Se désengager, Foncer, Aider) jouée à
 * la table sur le compte du tour d'un participant : l'action, ou l'action bonus
 * quand une règle le permet ; `disengaged` ou le mouvement en plus. Un état
 * qui interdit le geste : rien n'est dépensé, `interdit` le dit.
 */
export async function jouerActionCommunePour(
  supabase: TypedClient,
  params: { campaignId: string; actor: { participantId: string }; action: ActionCommune; vitesseMetres: number; enBonusPermis: readonly string[]; attacksPerAction: number; callerIsGm: boolean; callerId?: string; /** V4-195 (Hâte) : Foncer et Se désengager entrent dans son action en plus, une fois par tour. */ actionLimitee?: boolean },
): Promise<({ over: boolean; budget: TurnBudget; enBonus: boolean; actionLimitee?: true } & Interdit) | null> {
  let enBonus = false;
  let parLaHate = false;
  const r = await updateTurnBudgetFor(
    supabase,
    params,
    (initial, ctx) => {
      enBonus = enActionBonus(initial, params.action, params.enBonusPermis);
      const interdit = interditParEtats(ctx.profil, enBonus ? "bonus" : "action", initial);
      if (interdit) return { budget: initial, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
      const joue = jouerActionCommune(initial, params.action, { ...params, compterGeste: false, actionLimitee: params.actionLimitee === true && ctx.once[ONCE_ACTION_LIMITEE] !== ctx.ownStamp });
      parLaHate = joue.actionLimitee === true;
      return { budget: joue.budget, over: joue.over };
    },
    undefined,
    params.actionLimitee ? (once, stamp) => (parLaHate ? daterDuTour(once, [ONCE_ACTION_LIMITEE], stamp) : once) : undefined,
  );
  return r ? { ...r, enBonus, ...(parLaHate ? { actionLimitee: true as const } : {}) } : null;
}

/**
 * V4-183 — Se cacher à la table paie l'action (l'action bonus par la Ruse,
 * l'action prise) ; un état qui interdit le geste le refuse, rien n'est payé.
 */
export async function seCacherPour(
  supabase: TypedClient,
  params: { campaignId: string; actor: { participantId: string }; enBonusPermis: readonly string[]; attacksPerAction: number; callerIsGm: boolean; callerId?: string; /** V4-195 (Hâte) : Se cacher entre dans son action en plus, une fois par tour. */ actionLimitee?: boolean },
): Promise<({ over: boolean; budget: TurnBudget; enBonus: boolean; actionLimitee?: true } & Interdit) | null> {
  let enBonus = false;
  let parLaHate = false;
  const r = await updateTurnBudgetFor(
    supabase,
    params,
    (initial, ctx) => {
      enBonus = enActionBonus(initial, "hide", params.enBonusPermis);
      const interdit = interditParEtats(ctx.profil, enBonus ? "bonus" : "action", initial);
      if (interdit) return { budget: initial, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
      const paye = payerSeCacher(initial, { ...params, actionLimitee: params.actionLimitee === true && ctx.once[ONCE_ACTION_LIMITEE] !== ctx.ownStamp });
      parLaHate = paye.actionLimitee === true;
      return { budget: paye.budget, over: paye.over };
    },
    undefined,
    params.actionLimitee ? (once, stamp) => (parLaHate ? daterDuTour(once, [ONCE_ACTION_LIMITEE], stamp) : once) : undefined,
  );
  return r ? { ...r, enBonus, ...(parLaHate ? { actionLimitee: true as const } : {}) } : null;
}

/**
 * V4-90 — l'interaction gratuite avec un objet à la table : la première du
 * tour ne coûte rien (`interaction` sur le budget), la suivante paie l'action
 * (un état qui interdit l'action la refuse alors, rien n'est payé).
 */
export async function interagirPour(
  supabase: TypedClient,
  params: { campaignId: string; actor: { participantId: string } | { entityId: string }; gratuitesParTour: number; callerIsGm: boolean; callerId?: string; /** V4-183 : ne rien compter hors de son tour (une arme changée depuis la fiche). */ seulementSonTour?: boolean; /** V4-195 (Hâte) : Utiliser un objet entre dans son action en plus, une fois par tour. */ actionLimitee?: boolean },
): Promise<({ over: boolean; budget: TurnBudget; payee: "gratuite" | "action"; actionLimitee?: true } & Interdit) | null> {
  let payee: "gratuite" | "action" = "gratuite";
  let parLaHate = false;
  const r = await updateTurnBudgetFor(
    supabase,
    params,
    (initial, ctx) => {
      if (params.seulementSonTour && !ctx.ownTurn) return null;
      const x = interagirAvecUnObjet(initial, { gratuitesParTour: params.gratuitesParTour });
      payee = x.payee;
      if (x.payee === "action") {
        const interdit = interditParEtats(ctx.profil, "action", initial);
        if (interdit) return { budget: initial, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
        // V4-195 (Hâte) : l'action épuisée, l'action en plus limitée paie l'objet utilisé.
        if (x.over && params.actionLimitee && ctx.once[ONCE_ACTION_LIMITEE] !== ctx.ownStamp) {
          parLaHate = true;
          return { budget: initial, over: false };
        }
      }
      return { budget: x.budget, over: x.over };
    },
    undefined,
    params.actionLimitee ? (once, stamp) => (parLaHate ? daterDuTour(once, [ONCE_ACTION_LIMITEE], stamp) : once) : undefined,
  );
  return r ? { ...r, payee, ...(parLaHate ? { actionLimitee: true as const } : {}) } : null;
}

/**
 * V4-67 — Se tenir prêt à la table : l'action du tour se paie, et la
 * préparation se pose sur la ligne (`poserPret`, datée de son propre tour).
 * Un état qui interdit l'action : rien n'est payé ni posé.
 */
export async function preparerPour(
  supabase: TypedClient,
  params: { campaignId: string; actor: { participantId: string }; declencheur: Declencheur; action: ActionPrepareeKind; attacksPerAction: number; callerIsGm: boolean; callerId?: string },
): Promise<({ over: boolean; budget: TurnBudget } & Interdit) | null> {
  return updateTurnBudgetFor(
    supabase,
    params,
    (initial, ctx) => {
      const interdit = interditParEtats(ctx.profil, "action", initial);
      if (interdit) return { budget: initial, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
      return spendTurnBudget(initial, "action", params.attacksPerAction);
    },
    undefined,
    (once, stampDeSonTour) => poserPret(once, params.declencheur, params.action, stampDeSonTour),
  );
}

/**
 * Fougue (« une fois par tour ») — une activation au clic limitée par tour ou
 * par round : la limite tient-elle encore ? Hors combat, ou si l'acteur n'y est
 * pas, rien n'est compté : `true`. Même compte que les réactions (`turn_usage.once`).
 */
export async function activationLimitAllows(
  supabase: TypedClient,
  params: { campaignId: string; actor: { entityId: string }; key: string; per: "turn" | "round"; callerIsGm: boolean },
): Promise<boolean> {
  const lu = await readTurnUsage(supabase, params);
  if (!lu) return true;
  return limitAllows(lu.usage, params.key, params.per, lu.stamp);
}

/**
 * V4-172 (Foulée preste) — l'action Bonus du tour en cours est-elle déjà
 * dépensée ? `null` hors combat (pas de tour : permis). Coût : le combat et
 * ses lignes (deux lectures), seulement quand une condition le demande.
 */
export async function actionBonusPriseCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; callerIsGm: boolean }): Promise<boolean | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return null;
  const ownIndex = Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  return budgetForTurn(lu.success ? lu.data.budget : undefined, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ownIndex)).bonus < 1;
}

/**
 * V4-197 (Vœu d'hostilité) — « lorsque vous entreprenez l'action Attaque » : l'action Attaque est prise ce tour
 * (une première attaque faite) ou peut encore l'être (l'action n'est pas dépensée). Faux quand l'action est partie
 * ailleurs (Magie, Foncer) sans attaque. `null` hors combat. Coût : le combat et ses lignes (deux lectures).
 */
export async function actionAttaqueCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; callerIsGm: boolean }): Promise<boolean | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return null;
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id)));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  return usage.once[ONCE_PREMIERE_ATTAQUE] === stamp || budgetForTurn(usage.budget, stamp).action >= 1;
}

/**
 * V4-125 (Visée appliquée) — les mètres parcourus pendant le tour en cours du
 * participant, lus sur son compte de tour ; 0 hors combat ou sans compte.
 * Coût : le combat et ses lignes (deux lectures).
 */
export async function metresParcourusCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; callerIsGm: boolean }): Promise<number> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return 0;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return 0;
  const ownIndex = Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  return budgetForTurn(lu.success ? lu.data.budget : undefined, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ownIndex)).moved ?? 0;
}

/**
 * V4-133 (Entrechats dimensionnels) — l'un de ces usages « une fois » est-il
 * daté du tour en cours du personnage (`attaque:premiere`, `action:magie`) ?
 * `null` hors combat ou hors du combat. Coût : le combat, ses lignes.
 */
export async function faitCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; cles: readonly string[]; callerIsGm: boolean }): Promise<boolean | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return null;
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id)));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  const once = (lu.success ? lu.data : EMPTY_TURN_USAGE).once;
  return params.cles.some((cle) => once[cle] === stamp);
}

/**
 * V4-197 (Main guérisseuse dans le Déluge) — les usages « une fois » du compte de tour du personnage et le timbre de son
 * tour, à lire avant d'agir ; `null` hors combat ou sans ligne. Coût : le combat et ses lignes.
 */
export async function usagesDuTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; callerIsGm: boolean }): Promise<{ once: TurnUsage["once"]; stamp: string } | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return null;
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id)));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  return { once: (lu.success ? lu.data : EMPTY_TURN_USAGE).once, stamp };
}

/**
 * V4-197 (Châtiment d'exaltation) — un total tiré gardé sur le compte de tour du personnage (`cle` → `<son tour>|<total>`),
 * pour le répartir au geste suivant sans relancer : lu (`null` s'il n'est pas de son dernier tour), ou posé.
 * Coût : le combat et ses lignes ; une écriture pour poser.
 */
export async function totalGardeCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; cle: string; callerIsGm: boolean }): Promise<number | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.entity_id === params.actor.entityId);
  if (!row) return null;
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, Math.max(0, orderParticipants(participants).findIndex((o) => o.id === row.id)));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  const valeur = (lu.success ? lu.data : EMPTY_TURN_USAGE).once[params.cle];
  const [quand, total] = (valeur ?? "").split("|");
  return quand === stamp && total !== undefined && /^\d+$/.test(total) ? Number(total) : null;
}

export async function garderUnTotalCeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; cle: string; total: number; callerIsGm: boolean }): Promise<boolean> {
  const r = await updateTurnBudgetFor(supabase, params, (initial) => ({ budget: initial, over: false }), undefined, (once, stamp) => ({ ...once, [params.cle]: `${stamp}|${Math.max(0, Math.floor(params.total))}` }));
  return r !== null;
}

async function readTurnUsage(
  supabase: TypedClient,
  params: { campaignId: string; actor: { entityId: string } | { participantId: string }; callerIsGm: boolean },
): Promise<{ usage: TurnUsage; stamp: string } | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => ("entityId" in params.actor ? p.entity_id === params.actor.entityId : p.id === params.actor.participantId));
  if (!row) return null;
  const lu = zTurnUsage.safeParse(row.turn_usage);
  return { usage: lu.success ? lu.data : EMPTY_TURN_USAGE, stamp: turnStamp(combat.round, combat.turn_index) };
}

/**
 * V3.1-169 (ADR 0077) — dépenser le mouvement : seulement pendant le tour du
 * participant (un déplacement hors de son tour ne compte pas). `null` hors
 * combat, hors de son tour, ou s'il n'est pas dans le combat.
 */
export async function spendMovementFor(
  supabase: TypedClient,
  params: {
    campaignId: string;
    actor: { participantId: string };
    metres: number;
    speedMetres: number;
    callerIsGm: boolean;
    /**
     * V4-197 (Aura d'entrain) : le bonus de Vitesse des auras (pieds) là où le pas part et là où il arrive, et la
     * Vitesse en mètres pour un bonus donné. Le bonus gagné se garde jusqu'à la fin de son tour suivant.
     */
    aura?: { depart: number; arrivee: number; vitessePour: (piedsEnPlus: number) => number };
    /** V4-195 (Clignotement) : la distance à vol d'oiseau du pas, lue pour la réapparition à 3 m au choix. */
    droit?: number;
  },
): Promise<({ over: boolean; moved: number; budget: TurnBudget; speedMetres: number; /** V4-195 : le pas était la réapparition du Clignotement. */ reapparition?: true } & Interdit) | null> {
  let moved = 0;
  let reapparition = false;
  let vitesse = params.speedMetres;
  let demi: { stamp: string; reste: number } | null = null;
  const a = params.aura;
  const r = await updateTurnBudgetFor(
    supabase,
    params,
    (budget, ctx) => {
      if (!ctx.ownTurn) {
        // V4-197 (Vengeur implacable) : hors de son tour, seul le demi-déplacement d'après le coup se compte.
        const pas = pasSurLeDemiDeplacement(ctx.once, ctx.stamp, params.metres);
        if (!pas) return null;
        moved = pas.moved;
        demi = { stamp: ctx.stamp, reste: pas.reste };
        return { budget, over: pas.over };
      }
      // V4-195 (Clignotement) : de retour du Plan Éthéré, le premier pas de 3 m au plus est la réapparition, sans mouvement.
      if (params.droit !== undefined && retourLibre(ctx.once, ctx.ownStamp, budget.moved ?? 0, params.droit)) {
        reapparition = true;
        return { budget, over: false };
      }
      if (a) vitesse = a.vitessePour(Math.max(a.depart, vitesseDAuraGardee(ctx.once, ctx.ownStamp)));
      // V4-105 (D8) : Vitesse 0 (Empoigné, Entravé, Paralysé…) : tout déplacement dépasse.
      const interdit = interditParEtats(ctx.profil, "movement", budget);
      if (interdit) {
        const spent = spendMovement(budget, params.metres, 0);
        moved = spent.moved;
        return { budget: spent.budget, over: true, interdit: nomDeLInterdit(interdit, ctx.profil.definitions) };
      }
      const spent = spendMovement(budget, params.metres, vitesse);
      moved = spent.moved;
      return spent;
    },
    undefined,
    (once, stamp) => {
      if (demi) return poserDemiDeplacement(once, demi.stamp, demi.reste);
      if (reapparition) return sansLeRetour(once);
      const sans = sansLeRetour(once);
      const avecAura = a && Math.max(a.depart, a.arrivee) > 0 ? garderLaVitesseDAura(sans, Math.max(a.depart, a.arrivee), stamp) : sans;
      // V4-197 (Fente, esquisse A) : le pas de ce tour, d'un seul geste (un trait droit), lu par une réaction à élan.
      return poserDernierPas(avecAura, stamp, moved);
    },
  );
  return r ? { ...r, moved, speedMetres: vitesse, ...(reapparition ? { reapparition: true as const } : {}) } : null;
}

/**
 * V4-195 (Clignotement) — de retour du Plan Éthéré au début de son tour, la réapparition à 3 m au choix s'offre
 * pour ce tour (`offrirLeRetour`). Coût : le combat, ses lignes, une écriture.
 */
export async function offrirLaReapparition(supabase: TypedClient, params: { campaignId: string; participantId: string }): Promise<void> {
  await updateTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, callerIsGm: true }, (budget) => ({ budget, over: false }), undefined, (once, stamp) => offrirLeRetour(once, stamp));
}

/**
 * V4-107 — un objet de sort qu'on déplace sur le plan (l'Arme spirituelle) :
 * compté comme le pas d'un PJ, au tour de son lanceur (la pose à 18 m au tour
 * du lancer, 6 m ensuite) ; un dépassement est refusé à une joueuse
 * (`bloquer`, rien n'est écrit), signalé au MJ qui peut corriger le plan. `null` hors du tour du lanceur ou pour un objet
 * dont le déplacement n'est pas connu. Coût : le combat, ses lignes, une écriture.
 */
export async function spendSpellObjectMovement(
  supabase: TypedClient,
  params: { campaignId: string; participantId: string; metres: number; callerIsGm: boolean; /** Un dépassement n'écrit rien et rend `over` (la joueuse est refusée). */ bloquer?: boolean },
): Promise<{ over: boolean; moved: number; speed: number } | null> {
  let refuse = false;
  let moved = 0;
  let speed = 0;
  const r = await updateTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: params.participantId }, callerIsGm: params.callerIsGm }, (budget, ctx) => {
    if (!ctx.ownTurn || !estObjetDeSort(ctx.row)) return null;
    const permis = vitesseDeLObjetDeSort(ctx.row.rule_key, ctx.once, ctx.ownStamp);
    if (permis === null) return null;
    speed = permis;
    const spent = spendMovement(budget, params.metres, permis);
    moved = spent.moved;
    if (spent.over && params.bloquer) {
      refuse = true;
      return null;
    }
    return spent;
  });
  if (refuse) return { over: true, moved, speed };
  return r ? { over: r.over, moved, speed } : null;
}

/**
 * V4-197 (Charge de la bête des terres) — le pas d'une créature convoquée sans fiche de personnage (la bête d'un rôdeur),
 * dont la table ne compte pas le mouvement : seul le dernier pas s'écrit, daté du tour EN COURS (elle agit au tour de son
 * maître), d'un seul geste (un trait droit), lu par le coup à élan comme pour la Fente.
 */
export async function poserLeDernierPasDe(supabase: TypedClient, params: { campaignId: string; actor: { participantId: string }; metres: number; callerIsGm: boolean }): Promise<void> {
  let enCours = "";
  await updateTurnBudgetFor(
    supabase,
    params,
    (budget, ctx) => {
      enCours = ctx.stamp;
      return { budget, over: false };
    },
    undefined,
    (once) => poserDernierPas(once, enCours, params.metres),
  );
}

/** Lire le compte de tour d'un participant, le transformer (`null` : ne rien écrire), le réécrire. */
export async function updateTurnBudgetFor(
  supabase: TypedClient,
  params: {
    campaignId: string;
    actor: { entityId: string } | { participantId: string };
    callerIsGm: boolean;
    effets?: readonly BriquesDEffet[];
    /** V4-133 (ADR 0161) : avec l'appelant, une action ou une action Bonus payée fait tomber les effets qui finissent sur `action_taken`. */
    callerId?: string;
    /** Les effets que ce geste vient de poser, gardés (`clé/effet`, ou `clé` pour toute la règle). */
    epargner?: readonly string[];
  },
  transform: (
    budget: TurnBudget,
    ctx: {
      ownTurn: boolean;
      profil: ReturnType<typeof profilDEtats>;
      /** V4-107 */ row: CombatParticipantRow;
      once: TurnUsage["once"];
      ownStamp: string;
      /** V4-197 : la date du tour EN COURS (celui d'un autre, hors de son tour). */
      stamp: string;
    },
  ) => ({ budget: TurnBudget; over: boolean } & Interdit) | null,
  limitKey?: string,
  /** V4-67 : réécrire les usages « une fois » avec ce geste (Se tenir prêt y pose sa préparation). */
  onceTransform?: (once: TurnUsage["once"], stamp: string) => TurnUsage["once"],
): Promise<({ over: boolean; budget: TurnBudget } & Interdit) | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const ordre = orderParticipants(participants);
  const row = participants.find((p) => ("entityId" in params.actor ? p.entity_id === params.actor.entityId : p.id === params.actor.participantId));
  if (!row) return null;
  // V4-107 : un objet de sort n'a pas de tour ; il se compte au tour de celui qui l'a posé.
  const tourDe = estObjetDeSort(row) ? (row.summoned_by ?? row.id) : row.id;
  const ownIndex = Math.max(0, ordre.findIndex((o) => o.id === tourDe));
  const lu = zTurnUsage.safeParse(row.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  const ownStamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ownIndex);
  // V4-188 : au tour neuf, le cavalier d'une monture contrôlée se déplace à la vitesse de sa monture (la table comme le solo).
  const budget = mouvementEnSelle(budgetForTurn(usage.budget, ownStamp), etatsDe(row), usage.budget?.at !== ownStamp);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const stamp = turnStamp(combat.round, combat.turn_index);
  const spent = transform(budget, { ownTurn: combat.turn_index === ownIndex, profil: etatsDeLaLigne(row, params.effets, definitions), row, once: usage.once, ownStamp, stamp });
  if (!spent) return null;
  const avecLimite = limitKey ? { ...usage.once, [limitKey]: stamp } : usage.once;
  const next = { ...usage, budget: spent.budget, once: onceTransform && !spent.interdit ? onceTransform(avecLimite, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, ownIndex)) : avecLimite };
  if (params.callerIsGm) await updateCombatParticipant(supabase, row.id, { turnUsage: next as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: row.id, turn_usage: next }] });
  if (params.callerId && !spent.interdit && actionPrise(budget, spent.budget)) {
    await finirApresUneAction(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: params.callerIsGm, ligne: row, participants, ...(params.epargner ? { epargner: params.epargner } : {}) });
  }
  return spent;
}

/**
 * V4-64 (ADR 0151) — le tour du personnage solo en combat : sa ligne, son
 * compte de tour et la date de son tour (la même que la table, `ownTurnStamp`).
 * En solo, `turn_index` ne bouge pas et le round avance à la fin du tour des
 * PNJ : la date change donc à chaque tour du personnage. `null` hors combat, ou
 * si le personnage n'est pas dans le combat. Coût : le combat, ses lignes.
 */
export async function lireTourDuPj(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string },
): Promise<{ combatId: string; round: number; ligne: CombatParticipantRow; lignes: CombatParticipantRow[]; usage: TurnUsage; budget: TurnBudget; stamp: string; /** Sa place dans l'ordre du combat. */ rang: number } | null> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return null;
  const lignes = await listCombatParticipants(supabase, combat.id);
  const ligne = lignes.find((p) => p.entity_id === params.entityId);
  if (!ligne) return null;
  const ordre = orderParticipants(lignes);
  const rang = Math.max(0, ordre.findIndex((o) => o.id === ligne.id));
  const stamp = ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rang);
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  // V4-188 : au tour neuf, le cavalier d'une monture contrôlée se déplace à la vitesse de sa monture.
  const neuf = usage.budget?.at !== stamp;
  const etats = Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [];
  return { combatId: combat.id, round: combat.round, ligne, lignes, usage, budget: mouvementEnSelle(budgetForTurn(usage.budget, stamp), etats, neuf), stamp, rang };
}

/**
 * V4-64 (ADR 0151) — dépenser un geste du personnage solo sur son compte de
 * tour (une écriture de sa ligne ; la joueuse est la MJ de sa partie solo).
 * `neuf` : ce geste ouvre le tour. Jamais bloquant : `over` le dit.
 */
export async function depenserGesteSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; cout: CoutDuGeste; attacksPerAction: number; once?: readonly string[]; effets?: readonly BriquesDEffet[]; /** V4-133 (ADR 0161) : l'appelant, pour `action_taken`. */ callerId?: string; /** V4-195 : ce que le geste accorde aussitôt payé (la Pointe du Repli expéditif). */ accorde?: readonly { kind: "movement"; amount: number }[] },
): Promise<({ budget: TurnBudget; over: boolean; neuf: boolean; lu: NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>> } & Interdit) | null> {
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  // V4-105 (D8) : un geste que ses états interdisent ne se paie pas ; l'appelant le dit au journal.
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const interdit = interditParEtats(etatsDeLaLigne(lu.ligne, params.effets, definitions), params.cout.light === "extra" ? "bonus" : params.cout.kind, lu.budget);
  if (interdit) return { budget: lu.budget, over: true, neuf, lu, interdit: nomDeLInterdit(interdit, definitions) };
  // V4-173 (Briseur de hordes) : la distance de la cible initiale à la nouvelle, lue sur le plan (null sans positions).
  const h = params.cout.horde;
  const cout: CoutDuGeste = h
    ? (() => {
        const pos = (id: string | undefined) => {
          const l = id ? lu.lignes.find((x) => x.id === id.replace(/^participant:/, "")) : undefined;
          return l && l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null;
        };
        const de = pos(lu.budget.derniereCible);
        const a = pos(h.cible);
        return { ...params.cout, horde: { ...h, distanceM: de && a ? distance(de, a) : null } };
      })()
    : params.cout;
  // V4-195 (Hâte) : l'action en plus limitée, une fois par tour (datée dans `once`).
  const coutLimite0: CoutDuGeste = cout.actionLimitee && lu.usage.once[ONCE_ACTION_LIMITEE] === lu.stamp ? { ...cout, actionLimitee: false } : cout;
  // V4-197 (Magie de guerre) : après un sort d'une action, l'attaque d'arme se paie par l'action Bonus.
  const coutLimite: CoutDuGeste =
    coutLimite0.kind === "attack" &&
    coutLimite0.light === undefined &&
    ((coutLimite0.apresUnSort && attaqueEnBonusApresUnSort(lu.budget, lu.usage.once, lu.stamp)) || (coutLimite0.pendantLaConcentration && attaqueEnBonusPendantLaConcentration(lu.budget)))
      ? { kind: "bonus" }
      : coutLimite0;
  // V4-197 (Frappes agiles) : la frappe à mains nues offerte par l'Inspiration dépensée ce tour ne coûte rien.
  // V4-197 (Prêtre de guerre) : l'attaque qu'une activation a offerte ce tour ne coûte rien, une fois.
  const offerteParActivation = coutLimite.kind === "attack" && coutLimite.light === undefined && attaqueOfferte(lu.usage.once, lu.stamp);
  const offerte = (coutLimite.frappeAgile === true && frappeAgileOfferte(lu.usage.once, lu.stamp)) || offerteParActivation;
  const paye0 = offerte ? { budget: { ...lu.budget, gestures: (lu.budget.gestures ?? 0) + 1 }, over: false } : depenserGeste(lu.budget, coutLimite, params.attacksPerAction);
  // V4-247 (Vif carquois) : l'action Bonus qui paie l'attaque en ouvre d'autres.
  const parLeCarquois = coutLimite.kind === "bonus" && coutLimite0.kind === "attack" && coutLimite0.pendantLaConcentration && (coutLimite0.attaquesParBonus ?? 1) > 1 && !paye0.over;
  const paye = parLeCarquois ? { ...paye0, budget: attaquesOuvertesParLeBonus(paye0.budget, coutLimite0.attaquesParBonus!) } : paye0;
  const spent = { ...paye, budget: (params.accorde ?? []).reduce((b, g) => grantTurnBudget(b, g), paye.budget) };
  const aDater = [...(params.once ?? []), ...(params.cout.kind === "attack" || params.cout.light === "extra" ? [ONCE_PREMIERE_ATTAQUE] : []), ...(params.cout.kind === "magic" ? [ONCE_MAGIE] : []), ...(paye.actionLimitee ? [ONCE_ACTION_LIMITEE] : []), ...(params.cout.sortDAction ? [ONCE_SORT_D_ACTION] : [])];
  const datee = aDater.length > 0 ? daterDuTour(lu.usage.once, aDater, lu.stamp) : lu.usage.once;
  const once = offerteParActivation ? attaqueOfferteJouee(datee, lu.stamp) : offerte ? frappeAgileJouee(datee, lu.stamp) : datee;
  await updateCombatParticipant(supabase, lu.ligne.id, { turnUsage: { ...lu.usage, budget: spent.budget, once } as unknown as Json });
  if (params.callerId && actionPrise(lu.budget, spent.budget)) {
    await finirApresUneAction(supabase, { campaignId: params.campaignId, callerId: params.callerId, callerIsGm: true, ligne: lu.ligne, participants: lu.lignes });
  }
  // La ligne relue porte le compte écrit (V4-195 : la fin du tour y lit l'action de Hâte datée).
  const ligne = { ...lu.ligne, turn_usage: { ...lu.usage, budget: spent.budget, once } as unknown as Json };
  return { ...spent, neuf, lu: { ...lu, budget: spent.budget, usage: { ...lu.usage, budget: spent.budget, once }, ligne, lignes: lu.lignes.map((l) => (l.id === ligne.id ? ligne : l)) } };
}

/**
 * V4-130 — dater des usages du tour (Coup brutal, Frénésie) sur la ligne du
 * participant, de la date de SON tour ; une joueuse par changement signé.
 * Hors combat : rien. Coût : le combat, ses lignes, une écriture.
 */
export async function daterPourLeTour(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; cles: readonly string[]; callerIsGm: boolean }): Promise<boolean> {
  const r = await updateTurnBudgetFor(supabase, params, (initial) => ({ budget: initial, over: false }), undefined, (once, stamp) => daterDuTour(once, params.cles, stamp));
  return r !== null;
}

/**
 * V4-172 (Déluge de coups) — réécrire les usages « une fois » du tour du
 * personnage avec ce qu'ils valent déjà (le compte des frappes du Déluge), sans
 * rien dépenser. Hors combat : rien. Coût : le combat, ses lignes, une écriture.
 */
export async function reecrireLesUsagesDuTour(
  supabase: TypedClient,
  params: { campaignId: string; actor: { entityId: string } | { participantId: string }; callerIsGm: boolean },
  onceTransform: (once: TurnUsage["once"], stamp: string) => TurnUsage["once"],
): Promise<boolean> {
  const r = await updateTurnBudgetFor(supabase, params, (initial) => ({ budget: initial, over: false }), undefined, onceTransform);
  return r !== null;
}

/**
 * V4-125 (Frappe malicieuse, Repli) — s'éloigner ne provoque plus d'attaque
 * d'opportunité ce tour-ci (`disengaged`, comme Se désengager), sans dépenser
 * d'action. Hors combat : rien. Coût : le combat, ses lignes, une écriture.
 */
export async function poserRepli(supabase: TypedClient, params: { campaignId: string; actor: { entityId: string }; callerIsGm: boolean }): Promise<boolean> {
  const r = await updateTurnBudgetFor(supabase, params, (initial) => ({ budget: { ...initial, disengaged: true }, over: false }));
  return r !== null;
}

/**
 * V4-138 — dépenser la Réaction d'un participant (le familier qui attaque à
 * la place d'une attaque de son maître). Le MJ écrit directement ; une
 * joueuse, par le changement signé du moteur. `false` : déjà dépensée ce
 * round, ou hors combat ; rien n'est écrit.
 */
export async function depenserReactionPour(supabase: TypedClient, params: { campaignId: string; participantId: string; callerIsGm: boolean }): Promise<boolean> {
  const combat = await getActiveCombatForCampaign(supabase, params.campaignId);
  if (!combat || combat.status !== "running") return false;
  const participants = params.callerIsGm
    ? await listCombatParticipants(supabase, combat.id)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const row = participants.find((p) => p.id === params.participantId);
  if (!row) return false;
  const lu = zTurnUsage.safeParse(row.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  if (usage.reaction_at !== null && usage.reaction_at.split(":")[0] === String(combat.round)) return false;
  const next = recordUse(usage, { key: null, reaction: true, stamp: turnStamp(combat.round, combat.turn_index) });
  if (params.callerIsGm) await updateCombatParticipant(supabase, row.id, { turnUsage: next as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: row.id, turn_usage: next }] });
  return true;
}

/**
 * V4-195 (Hâte) — un monstre (sans fiche de PJ) a-t-il l'action en plus limitée par ses effets qui durent ? Lu pour le MJ
 * seulement (les effets d'un monstre lui sont réservés). Coût (QUOTAS) : une lecture de ses effets, par action commune.
 */
export async function actionEnPlusDuMonstre(supabase: TypedClient, params: { campaignId: string; participantId: string; callerIsGm: boolean }): Promise<boolean> {
  if (!params.callerIsGm) return false;
  const cle = `participant:${params.participantId}`;
  const effets = (await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [], participantIds: [params.participantId] })).flatMap((r) => {
    const e = effectFromRow(r, cle);
    return e ? [e] : [];
  });
  return effets.length > 0 && ceQueDonnentSesEffets(effets, cle).actionEnPlusLimitee;
}
