import { zCorrection, type Correction } from "@/src/core/rules/correctionsALaMain";
import { budgetForTurn, ownTurnStamp, type TurnBudget } from "@/src/core/rules/turnBudget";
import { resteDuTour } from "@/src/core/rules/tourSolo";
import type { FractionsAnneau, TonAnneau } from "@/lib/ui/initiative";
import type { CommandesFiche } from "@/lib/ui/commandesFiche";

/**
 * V4-157 — la logique PURE du volet de combat (la fiche façon solo que
 * l'écran de bataille du MJ et celui des joueuses montrent). Rien n'est
 * stocké ici : tout se relit de l'état de jeu et du budget du tour (règle 16).
 */

// ---- l'anneau de PV -----------------------------------------------------------

/** L'anneau de PV d'une fiche : arc des PV, arc bleu des PV temporaires, ton. `null` sans maximum. */
export function fractionsAnneauPv(p: { current: number; max: number; temp: number }): FractionsAnneau | null {
  if (p.max <= 0) return null;
  const courant = Math.max(0, p.current);
  // Un tiers et deux tiers, comparés en entiers : 5 PV sur 15 est « bas », sans erreur d'arrondi.
  const ton: TonAnneau = courant <= 0 ? "hors" : courant * 3 <= p.max ? "bas" : courant * 3 <= 2 * p.max ? "moyen" : "plein";
  return { pv: Math.round(Math.min(1, courant / p.max) * 100), temp: Math.min(100, Math.round((100 * p.temp) / p.max)), ton };
}

// ---- la capsule du tour -------------------------------------------------------

export interface CapsuleTour {
  /** Une action est encore disponible (accordées « pas pour la Magie » comprises). */
  action: boolean;
  bonus: boolean;
  /** Attaques restantes de l'action Attaque ouverte ; 0 si aucune n'est ouverte. */
  attaques: number;
  /** V4-90 — l'interaction gratuite avec un objet est encore libre ce tour (la seconde prend l'action). */
  interaction: boolean;
  metresRestants: number;
  /** La vitesse plus les mètres accordés en plus ce tour. */
  metresTotal: number;
  /** 0 à 100 : la part du mouvement qui reste, pour la barre. */
  fraction: number;
}

/**
 * Ce qui reste du tour d'un participant. Le budget est daté de SON dernier
 * tour : un budget d'un tour passé se lit neuf, sans écriture au passage de
 * tour. `rang` commence à 1 (`PlayerCombatParticipant.order`).
 */
export function capsuleDuTour(p: {
  budget: TurnBudget | null | undefined;
  combat: { round: number; turnIndex: number };
  rang: number;
  vitesseMetres: number;
}): CapsuleTour {
  return capsuleDuBudget(budgetForTurn(p.budget ?? undefined, ownTurnStamp(p.combat, p.rang - 1)), p.vitesseMetres);
}

/** V4-207 — la capsule d'un budget déjà daté du bon tour (le solo, que le serveur relit ainsi). */
export function capsuleDuBudget(budget: TurnBudget, vitesseMetres: number): CapsuleTour {
  const reste = resteDuTour(budget, vitesseMetres);
  const total = Math.round((vitesseMetres + (budget.extraMovement ?? 0)) * 100) / 100;
  return {
    action: reste.action,
    bonus: reste.bonus,
    attaques: reste.attaques,
    interaction: budget.interaction !== true,
    metresRestants: reste.metres,
    metresTotal: total,
    fraction: total > 0 ? Math.min(100, (reste.metres / total) * 100) : 0,
  };
}

/** « 7,5 / 10,5 m » : le mouvement restant sur le total, selon la langue. */
export function libelleMetres(restants: number, total: number, locale: string): string {
  const nombre = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return `${nombre.format(restants)} / ${nombre.format(total)} m`;
}

// ---- les droits ---------------------------------------------------------------

export interface DroitsVolet {
  pv: boolean;
  epuisement: boolean;
  inspiration: boolean;
  /** Retirer un état, en poser un. */
  etats: boolean;
}

/**
 * Qui peut quoi. Le MJ a tout ; une joueuse suit les commandes que le serveur
 * rend avec sa fiche (`controls`, tirées de `table_settings.player_can_edit`),
 * le même mécanisme que la fiche large. L'épuisement est un état : il suit
 * « conditions », comme la route qui l'écrit.
 */
export function droitsDuVolet(p: { estMj: boolean; commandes: CommandesFiche }): DroitsVolet {
  if (p.estMj) return { pv: true, epuisement: true, inspiration: true, etats: true };
  return { pv: p.commandes.hp, epuisement: p.commandes.conditions, inspiration: p.commandes.inspiration, etats: p.commandes.conditions };
}

/** Un geste interdit garde sa place (`visibility: hidden`) : les jauges ne bougent pas. */
export function visibiliteDuGeste(permis: boolean): "visible" | "hidden" {
  return permis ? "visible" : "hidden";
}

// ---- les actions de base --------------------------------------------------------

export type CleActionDeBase =
  | "attack" | "dodge" | "dash" | "disengage" | "help" | "hide" | "ready" | "grapple" | "shove" | "search" | "study" | "influence" | "utilize";

/**
 * Ce que le code sait jouer : une action commune, Aider (qui nomme un allié),
 * Se cacher, Se tenir prêt, et (V4-90) Étudier, Influencer, Utiliser, qui
 * ouvrent un choix (cible, compétence, outil), et (V4-195) Chercher, qui ouvre
 * le choix de la compétence ; sinon, la phrase seule.
 */
export type BrancheAction = "commune" | "aide" | "cacher" | "pret" | "etudier" | "influencer" | "utiliser" | "chercher" | "aucune";

const BRANCHES: Record<CleActionDeBase, BrancheAction> = {
  attack: "aucune",
  dodge: "commune",
  dash: "commune",
  disengage: "commune",
  help: "aide",
  hide: "cacher",
  ready: "pret",
  grapple: "aucune",
  shove: "aucune",
  search: "chercher",
  study: "etudier",
  influence: "influencer",
  utilize: "utiliser",
};

/** Les treize actions de base dans l'ordre de l'auteur ; hors combat, aucune n'a de bouton (elles ont besoin d'un tour). */
export function actionsDeBaseDuVolet(p: { enCombat: boolean }): { cle: CleActionDeBase; branche: BrancheAction }[] {
  return (Object.keys(BRANCHES) as CleActionDeBase[]).map((cle) => ({ cle, branche: p.enCombat ? BRANCHES[cle] : "aucune" }));
}

/**
 * Ce qu'il reste à faire quand on finit son tour : de quoi décider d'afficher la confirmation « Finir le tour ? ».
 * Vide : tout est dépensé (ou rien n'est lisible), on finit sans demander.
 */
export function resteAFaire(c: Pick<CapsuleTour, "action" | "bonus" | "attaques" | "metresRestants">): Array<"action" | "bonus" | "attaques" | "mouvement"> {
  const reste: Array<"action" | "bonus" | "attaques" | "mouvement"> = [];
  if (c.action) reste.push("action");
  if (c.attaques > 0) reste.push("attaques");
  if (c.bonus) reste.push("bonus");
  if (c.metresRestants > 0) reste.push("mouvement");
  return reste;
}

// ---- V4-160 : les corrections à la main ------------------------------------------

/** La valeur absolue que la flèche écrit : l'actuelle plus le delta, bornée de 0 au maximum. */
export function valeurApresDelta(actuelle: number, delta: number, max: number): number {
  return Math.max(0, Math.min(max, actuelle + delta));
}

/** Les trois champs de la section « Corrections rares » ; chacun écrit une valeur absolue. */
export type ChampCorrection = "ac" | "temp_hp" | "initiative";

/**
 * Le corps de la route de correction d'après ce qu'on a tapé. `null` : champ
 * vide, ou pas un entier (rien n'est envoyé). Les bornes sont celles du schéma
 * `zCorrection`, que le serveur rejoue : ici on ne fait qu'éviter l'aller-retour.
 */
export function correctionDepuisSaisie(champ: ChampCorrection, texte: string): Extract<Correction, { kind: ChampCorrection }> | null {
  const net = texte.trim();
  if (!/^-?\d+$/.test(net)) return null;
  const parse = zCorrection.safeParse({ kind: champ, value: Number(net) });
  return parse.success ? (parse.data as Extract<Correction, { kind: ChampCorrection }>) : null;
}

/** V4-166 — ce que la ligne de combat d'un personnage dit de lui, en une clé : elle change quand ses PV ou ses états changent. */
export function cleDeLaLigne(l: { pv: number | null; pvTemporaires: number; etats: readonly string[] }): string {
  return `${l.pv ?? ""}:${l.pvTemporaires}:${[...l.etats].sort().join(",")}`;
}
