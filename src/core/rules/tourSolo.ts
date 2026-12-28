import { briseurDeHordesPermis, depenserBriseurDeHordes } from "./rodeur";
import { spendLightExtraAttack, spendTurnBudget, type TurnBudget, type TurnSpend } from "./turnBudget";

/**
 * V4-64 (ADR 0151) — le tour du personnage en solo, en combat, devient une
 * suite de gestes. Fonctions PURES sur le budget de la table (`turnBudget.ts`,
 * ADR 0076) : le solo ne compte plus à part. Hors combat, une phrase reste un
 * tour, et rien ici ne sert.
 *
 * Jamais bloquant (ADR 0029) : un geste hors budget est signalé, joué quand même.
 */

/** Ce qu'un geste coûte : le genre de dépense de la table, et la propriété Légère pour une attaque d'arme. */
export interface CoutDuGeste {
  kind: TurnSpend;
  /** `weapon` : une attaque avec une arme Légère (elle ouvre l'attaque en plus) ; `extra` : cette attaque en plus (action bonus). */
  light?: "weapon" | "extra";
  /** V4-125 : une action qu'une règle permet en action bonus (Se cacher par Ruse, Escamotage par Mains lestes) : l'action bonus, une fois l'action épuisée. */
  enBonusSi?: boolean;
  /** V4-197 (Magie de guerre) : une attaque d'arme qui se paie par l'action Bonus après un sort d'une action ce tour (`attaqueEnBonusApresUnSort`). */
  apresUnSort?: boolean;
  /** V4-197 (Magie de guerre) : ce geste est un sort d'une action ; le tour le date (`ONCE_SORT_D_ACTION`). */
  sortDAction?: true;
  /** V4-197 (Magie de guerre améliorée) : un sort qui prend deux attaques de l'action Attaque. */
  attaques?: 2;
  /** V4-197 (Frappes agiles) : une frappe à mains nues, offerte si une Inspiration vient de se dépenser ce tour. */
  frappeAgile?: true;
  /** V4-197 (Maître télékinétique) : concentré sur un sort qui l'accorde, l'attaque d'arme se paie par l'action Bonus une fois l'action épuisée. */
  pendantLaConcentration?: true;
  /** V4-247 (Vif carquois) : avec `pendantLaConcentration`, l'action Bonus paie ce nombre d'attaques (`attaquesOuvertesParLeBonus`). */
  attaquesParBonus?: number;
  /**
   * V4-173 : une attaque d'arme contre cette cible (`participant:<id>`), retenue comme cible initiale du tour. Avec
   * Briseur de hordes (`aLOption`), l'attaque qui dépasse le compte se joue gratuitement contre une autre créature à
   * 1,5 m de la cible initiale (`distanceM` de l'une à l'autre ; `null` sans plan), une fois par tour.
   */
  horde?: { aLOption: boolean; cible: string; distanceM: number | null };
  /**
   * V4-195 (Hâte) : le porteur a l'action en plus limitée, pas encore prise ce tour (l'appelant le lit dans
   * `turn_usage.once`), et ce geste y entre (une attaque, Foncer, Se désengager, Se cacher, Utiliser) ; l'action
   * épuisée, elle le paie, une seule attaque pour une attaque. `actionLimitee` du résultat : l'appelant la date.
   */
  actionLimitee?: boolean;
}

/** Dépenser un geste : la dépense de la table, et un geste de plus compté dans le tour. */
export function depenserGeste(budget: TurnBudget, cout: CoutDuGeste, attacksPerAction: number): { budget: TurnBudget; over: boolean; hordeBreaker?: true; actionLimitee?: true } {
  const h = cout.horde;
  if (h && cout.kind === "attack" && cout.light === undefined && actionEpuisee(budget) && briseurDeHordesPermis({ aLOption: h.aLOption, budget, cible: h.cible, distanceM: h.distanceM })) {
    return { budget: { ...depenserBriseurDeHordes(budget, h.cible), gestures: (budget.gestures ?? 0) + 1 }, over: false, hordeBreaker: true };
  }
  const kind = cout.enBonusSi && cout.kind === "action" && actionEpuisee(budget) && budget.bonus > 0 ? "bonus" : cout.kind;
  const r = cout.light === "extra" ? spendLightExtraAttack(budget) : spendTurnBudget(budget, kind, attacksPerAction, { lightWeapon: cout.light === "weapon", ...(cout.attaques ? { attaques: cout.attaques } : {}) });
  if (r.over && cout.actionLimitee && cout.light === undefined && (kind === "attack" || kind === "action")) {
    const cibleH = h && cout.kind === "attack" ? { derniereCible: h.cible } : {};
    return { budget: { ...budget, ...cibleH, attacks: 0, gestures: (budget.gestures ?? 0) + 1 }, over: false, actionLimitee: true };
  }
  // La cible de la dernière attaque d’arme : la cible initiale d’un Briseur de hordes qui suivrait.
  const cible = h && cout.kind === "attack" ? { derniereCible: h.cible } : {};
  return { budget: { ...r.budget, ...cible, gestures: (budget.gestures ?? 0) + 1 }, over: r.over };
}

/**
 * Ce geste continue-t-il un tour déjà commencé ? Oui quand le budget est daté
 * de ce tour et qu'une phrase y a déjà été jouée. Une activation de la fiche
 * dépense le budget sans compter de geste : elle ne fait pas d'une phrase une
 * suite (elle n'est pas journalisée comme un tour, « Annuler ce tour » ne
 * remonterait pas jusqu'à elle).
 */
export function suiteDuTour(budget: TurnBudget | undefined, stamp: string): boolean {
  return budget !== undefined && budget.at === stamp && (budget.gestures ?? 0) > 0;
}

/** L'action est dépensée : plus d'action, plus d'attaque de l'action Attaque, plus d'action accordée. */
export function actionEpuisee(budget: TurnBudget): boolean {
  return budget.action <= 0 && budget.attacks <= 0 && budget.extraNotMagic <= 0;
}

/** Les options en action bonus que le personnage connaît (le serveur les compte). */
export interface OptionsBonus {
  /** Deux armes Légères en main : l'attaque en plus est possible une fois ouverte. */
  attaqueEnPlus: boolean;
  /** Les aptitudes et sorts en action bonus, et les actions faisables en action bonus (Ruse). */
  autres: number;
}

/** Reste-t-il une action bonus qui serve à quelque chose ? */
export function bonusUtile(budget: TurnBudget, options: OptionsBonus): boolean {
  if (budget.bonus <= 0) return false;
  return (budget.lightAttack === true && options.attaqueEnPlus) || options.autres > 0;
}

/**
 * Le tour du personnage est-il fini ? Sur demande (« je finis mon tour »),
 * quand il est à terre (son tour est le jet contre la mort), quand plus aucun
 * adversaire n'est debout, ou quand l'action est dépensée et
 * qu'aucune action bonus utile ne reste. Le mouvement restant ne retient pas
 * le tour : se déplacer après avoir tout dépensé se dit dans la même phrase
 * que la dernière attaque, ou avant.
 */
export function tourDuPjFini(budget: TurnBudget, p: { finDemandee: boolean; bonus: OptionsBonus; adversairesDebout: number; pjATerre?: boolean; /** V4-195 (Hâte) : le porteur a l'action en plus limitée, pas encore prise ce tour. */ actionLimitee?: boolean }): boolean {
  // À terre, le tour du personnage est son jet contre la mort, rien d'autre (règles 2024).
  if (p.finDemandee || p.adversairesDebout <= 0 || p.pjATerre === true) return true;
  if (p.actionLimitee && actionEpuisee(budget)) return false;
  return actionEpuisee(budget) && !bonusUtile(budget, p.bonus);
}

/**
 * « Je finis mon tour », « je passe », « j'attends » — la phrase entière, pas
 * un mot dedans : « je passe derrière le comptoir » est un déplacement.
 */
const FIN_DE_TOUR = /^\s*(?:je\s+(?:finis|termine|passe|clos)(?:\s+(?:mon|le)\s+tour)?|fin\s+(?:de\s+mon|du)\s+tour|j['’]\s*attends(?:\s+la\s+suite)?)\s*[.!…]*\s*$/i;

export function estFinDeTour(texte: string): boolean {
  return FIN_DE_TOUR.test(texte);
}

/** Ce qui reste du tour, pour le dire au joueur. */
export interface ResteDuTour {
  action: boolean;
  attaques: number;
  bonus: boolean;
  metres: number;
}

export function resteDuTour(budget: TurnBudget, vitesseMetres: number): ResteDuTour {
  const metres = Math.max(0, vitesseMetres + (budget.extraMovement ?? 0) - (budget.moved ?? 0));
  return { action: budget.action > 0 || budget.extraNotMagic > 0, attaques: Math.max(0, budget.attacks), bonus: budget.bonus > 0, metres: Math.round(metres * 100) / 100 };
}
