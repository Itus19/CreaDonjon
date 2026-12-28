import { z } from "zod";
import type { ActivationCost, CastOption } from "../schemas/rule-blocks/playable";

/**
 * V3.1-164 (ADR 0076) — l'économie d'action d'un participant, comptée en
 * combat, en fonctions PURES. Rangée dans `turn_usage.budget` (ADR 0075) et
 * datée du dernier tour du participant : quand son tour change, le budget
 * repart neuf, sans aucune écriture au passage de tour (ni à son annulation).
 * Jamais bloquant (ADR 0029) : un dépassement est signalé, le MJ tranche.
 */

export const zTurnBudget = z.object({
  /** `"<round>:<turn_index>"` du tour du participant auquel ce budget appartient. */
  at: z.string(),
  action: z.number().int(),
  bonus: z.number().int(),
  /** Attaques restantes de l'action Attaque déjà ouverte (Attaque supplémentaire). */
  attacks: z.number().int(),
  /** Actions accordées qui ne paient pas l'action Magie (Sursaut d'action). */
  extraNotMagic: z.number().int(),
  /** V3.1-169 (ADR 0077) : mètres parcourus pendant le tour (absent : rien encore). */
  moved: z.number().min(0).optional(),
  /** Mètres accordés en plus de la vitesse pendant ce tour (Athlète accompli : la moitié de la Vitesse après un critique). */
  extraMovement: z.number().min(0).optional(),
  /** Une attaque de l'action Attaque faite avec une arme Légère ce tour : l'attaque en plus de la propriété Légère est ouverte (vrai), ou déjà faite (faux). */
  lightAttack: z.boolean().optional(),
  /** V4-64 (ADR 0151) : les gestes du personnage solo déjà joués dans ce tour (absent : aucun). La table ne s'en sert pas. */
  gestures: z.number().int().min(0).optional(),
  /** V4-65 : la créature s'est désengagée ce tour (posé par V4-66) : quitter une allonge ne provoque pas d'attaque d'opportunité. */
  disengaged: z.boolean().optional(),
  /** V4-173 (Briseur de hordes) : l'attaque en plus du tour est faite. */
  hordeBreaker: z.boolean().optional(),
  /** V4-173 : la cible de la dernière attaque d'arme du tour (la « cible initiale » du Briseur de hordes). */
  derniereCible: z.string().optional(),
  /** V4-90 : l'interaction gratuite avec un objet du tour est prise (dégainer, ouvrir une porte) ; la suivante paie l'action. */
  interaction: z.boolean().optional(),
});
export type TurnBudget = z.infer<typeof zTurnBudget>;

export const EMPTY_TURN_BUDGET: TurnBudget = { at: "", action: 1, bonus: 1, attacks: 0, extraNotMagic: 0 };

/** La date du dernier tour du participant (`ownTurnIndex` dans l'ordre) : celui du round en cours s'il est passé, sinon celui du round d'avant. */
export function ownTurnStamp(now: { round: number; turnIndex: number }, ownTurnIndex: number): string {
  return now.turnIndex >= ownTurnIndex ? `${now.round}:${ownTurnIndex}` : `${now.round - 1}:${ownTurnIndex}`;
}

/** Le budget de ce tour-ci : repris s'il est daté de ce tour, neuf sinon. */
export function budgetForTurn(stored: TurnBudget | undefined, ownStamp: string): TurnBudget {
  if (stored && stored.at === ownStamp) return stored;
  return { ...EMPTY_TURN_BUDGET, at: ownStamp };
}

/** Ce qu'une activation ou un geste coûte au budget. `reaction` se compte ailleurs (ADR 0075). */
export type TurnSpend = ActivationCost["action"];

/**
 * Dépenser. `attack` : la première attaque d'arme du tour ouvre l'action
 * Attaque (`attacks = attacksPerAction − 1`), les suivantes la consomment.
 * Une action accordée « pas pour la Magie » paie une action ou une attaque,
 * jamais l'action Magie.
 */
export function spendTurnBudget(budget: TurnBudget, kind: TurnSpend, attacksPerAction: number, opts: { lightWeapon?: boolean; attaques?: number } = {}): { budget: TurnBudget; over: boolean } {
  // V4-197 (Magie de guerre améliorée) : un sort à la place de plusieurs attaques de l'action Attaque, prises d'un coup.
  if (kind === "attack" && (opts.attaques ?? 1) > 1) {
    let r = spendTurnBudget(budget, "attack", attacksPerAction);
    let over = r.over;
    for (let i = 1; i < (opts.attaques ?? 1); i++) {
      r = spendTurnBudget(r.budget, "attack", attacksPerAction);
      over = over || r.over;
    }
    return { budget: r.budget, over };
  }
  switch (kind) {
    case "none":
    case "free":
    case "reaction":
      return { budget, over: false };
    case "bonus": {
      const next = { ...budget, bonus: budget.bonus - 1 };
      return { budget: next, over: next.bonus < 0 };
    }
    case "magic": {
      const next = { ...budget, action: budget.action - 1 };
      return { budget: next, over: next.action < 0 };
    }
    case "action":
      return payAction(budget);
    case "attack": {
      // Une attaque avec une arme Légère ouvre l'attaque en plus (propriété Légère), une seule fois par tour.
      const legere = (b: TurnBudget): TurnBudget => (opts.lightWeapon && b.lightAttack === undefined ? { ...b, lightAttack: true } : b);
      if (budget.attacks > 0) return { budget: legere({ ...budget, attacks: budget.attacks - 1 }), over: false };
      const r = payAction(budget);
      // En dépassement, aucune action Attaque ne s'ouvre : chaque attaque de plus reste signalée.
      if (r.over) return { budget: { ...r.budget, attacks: 0 }, over: true };
      return { budget: legere({ ...r.budget, attacks: Math.max(0, attacksPerAction - 1) }), over: false };
    }
  }
}

/**
 * Combat à deux armes — l'attaque en plus de la propriété Légère : une action
 * Bonus, après une attaque de l'action Attaque faite avec une arme Légère, une
 * fois par tour. Jamais bloquant : sans attaque Légère avant, `over` le dit.
 */
export function spendLightExtraAttack(budget: TurnBudget): { budget: TurnBudget; over: boolean } {
  const bonus = budget.bonus - 1;
  return { budget: { ...budget, bonus, lightAttack: false }, over: bonus < 0 || budget.lightAttack !== true };
}

function payAction(budget: TurnBudget): { budget: TurnBudget; over: boolean } {
  if (budget.action > 0) return { budget: { ...budget, action: budget.action - 1 }, over: false };
  if (budget.extraNotMagic > 0) return { budget: { ...budget, extraNotMagic: budget.extraNotMagic - 1 }, over: false };
  return { budget: { ...budget, action: budget.action - 1 }, over: true };
}

/** Accorder (Sursaut d'action : une action, pas pour la Magie ; Athlète accompli : du mouvement). */
export function grantTurnBudget(budget: TurnBudget, p: { kind: "action" | "bonus" | "movement"; amount: number; notMagic?: boolean }): TurnBudget {
  if (p.kind === "bonus") return { ...budget, bonus: budget.bonus + p.amount };
  // Du mouvement en plus (mètres), pour ce tour seulement : le budget repart neuf au tour suivant.
  if (p.kind === "movement") return { ...budget, extraMovement: Math.max(0, (budget.extraMovement ?? 0) + p.amount) };
  return p.notMagic ? { ...budget, extraNotMagic: budget.extraNotMagic + p.amount } : { ...budget, action: budget.action + p.amount };
}

/** Une option de lancement change le coût du sort : son temps d'incantation, et ses ressources s'ajoutent. */
export function applyCastOption(cost: ActivationCost, option: CastOption): ActivationCost {
  return {
    ...cost,
    action: option.changes.action ?? cost.action,
    resources: [...cost.resources, ...option.cost.resources],
    // V4-197 (Sorcellerie psionique) : payé par la ressource, le sort ne dépense pas d'emplacement.
    ...(option.replaces_slot ? { slot: undefined } : {}),
  };
}

/**
 * V3.1-169 (ADR 0077) — se déplacer pendant son tour dépense le mouvement :
 * `metres` s'ajoute à ce qui est déjà parcouru, comparé à la vitesse (en
 * mètres). Jamais bloquant : `over` le dit, le MJ tranche (Foncer double la
 * vitesse, il le sait).
 */
export function spendMovement(budget: TurnBudget, metres: number, speedMetres: number): { budget: TurnBudget; over: boolean; moved: number } {
  const moved = Math.round(((budget.moved ?? 0) + Math.max(0, metres)) * 100) / 100;
  return { budget: { ...budget, moved }, over: moved > speedMetres + (budget.extraMovement ?? 0) + 1e-9, moved };
}

/**
 * V4-133 (Fusion avec l'ombre, ADR 0161) — le geste qui a fait passer le
 * compte de `avant` à `apres` a-t-il payé une action (Magie, Attaque ouverte,
 * action accordée comprises) ou une action Bonus ? C'est ce qui émet
 * l'événement `action_taken`. Le mouvement n'en est pas une.
 */
export function actionPrise(avant: TurnBudget, apres: TurnBudget): boolean {
  return apres.action < avant.action || apres.bonus < avant.bonus || apres.extraNotMagic < avant.extraNotMagic;
}

/**
 * V4-133 (Entrechats dimensionnels) : l'usage « une fois » daté du tour quand
 * l'action Magie a été payée (l'action Attaque se lit par `attaque:premiere`).
 */
export const ONCE_MAGIE = "action:magie";
/**
 * V4-195 (Hâte) — l'action en plus du tour, limitée, est prise : datée dans `turn_usage.once` (pas dans le budget,
 * dont les clés sont contrôlées par le SQL des écritures signées).
 */
export const ONCE_ACTION_LIMITEE = "action:limitee";

/**
 * V4-90 — l'interaction gratuite avec un objet (SRD 5.2.1, « Interagir avec
 * des objets ») : une par tour sans rien payer (dégainer, ouvrir une porte),
 * la suivante prend l'action (l'action Utilisation). Le nombre d'interactions
 * gratuites vient des données (une, dans le SRD : `interaction` le compte
 * sur le budget, qui repart neuf à chaque tour). Jamais bloquant : sans
 * action, `over` le dit.
 */
export function interagirAvecUnObjet(budget: TurnBudget, p: { gratuitesParTour: number }): { budget: TurnBudget; over: boolean; payee: "gratuite" | "action" } {
  if (p.gratuitesParTour > 0 && !budget.interaction) return { budget: { ...budget, interaction: true }, over: false, payee: "gratuite" };
  const r = payAction(budget);
  return { ...r, payee: "action" };
}

/**
 * V4-247 (Vif carquois) — l'action Bonus qui vient de payer une attaque en ouvre `n` en tout : la première est celle
 * qui vient d'être payée, les autres restent à faire (`attacks`), sans rien payer de plus.
 */
export function attaquesOuvertesParLeBonus(budget: TurnBudget, n: number): TurnBudget {
  return n > 1 ? { ...budget, attacks: Math.max(budget.attacks, n - 1) } : budget;
}
