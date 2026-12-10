import type { Rng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import type { LastCharge, RuleResource } from "../schemas/rule-blocks/playable";

/**
 * V4-111 (brique A5) — les charges d'un objet, en fonctions PURES.
 *
 * Une charge est une ressource comme une autre (`state.resources` compte les
 * usages CONSOMMÉS). Deux choses s'ajoutent :
 *
 * - l'aube rend un nombre tiré (`recharge_amount`, « 1d6 + 1 »), une fois par
 *   aube passée, jamais au-delà du maximum ;
 * - dépenser la dernière charge fait lancer un dé (`last_charge`) ; à son
 *   seuil ou moins, l'objet est détruit ou devient ordinaire.
 *
 * Les dés passent par le `Rng` injecté : en jeu, celui du serveur (règle 8).
 */

/** L'heure de l'aube : celle où la lumière revient (`lightingAt` passe à « pénombre » à 6 h). */
export const DAWN_HOUR = 6;

const MINUTES_PAR_JOUR = 24 * 60;

export interface InstantDeJeu {
  day: number;
  hour: number;
  minute: number;
}

const minutes = (t: InstantDeJeu) => t.day * MINUTES_PAR_JOUR + t.hour * 60 + t.minute;

/**
 * Le nombre d'aubes levées entre deux instants : `depuis` exclu, `jusqua`
 * inclus. Un temps qui recule (une scène restaurée) n'en compte aucune.
 */
export function aubesEntre(depuis: InstantDeJeu, jusqua: InstantDeJeu): number {
  const a = minutes(depuis);
  const b = minutes(jusqua);
  if (b <= a) return 0;
  // L'aube du jour J tombe à J × 1440 + 6 h ; on compte celles de ]a, b].
  const avant = (m: number) => Math.floor((m - DAWN_HOUR * 60) / MINUTES_PAR_JOUR);
  return avant(b) - avant(a);
}

/** Ce que la recharge lit d'une ressource : son maximum déjà calculé par la fiche. */
export interface RessourceACharges {
  key: string;
  max: number;
  recharge: RuleResource["recharge"];
  recharge_amount?: FormulaNode;
  last_charge?: LastCharge;
}

/** Un nombre tiré par le serveur pour une recharge. Une formule invalide ne rend rien, et le dit. */
export function tirerRecharge(formule: FormulaNode, rng: Rng): number {
  return Math.max(0, Math.floor(evaluate(formule, {}, rng, "roll").value));
}

export interface JetDeRecharge {
  key: string;
  /** Le nombre tiré. */
  tire: number;
  /** Ce qui revient vraiment : le tirage, borné par ce qui manquait. */
  rendu: number;
}

/**
 * Les ressources « à l'aube », après `aubes` aubes : celles qui ont une
 * formule regagnent le tirage à chaque aube, les autres reviennent en
 * entier. Un objet plein ne lance aucun dé.
 */
export function rechargerALAube(
  ressources: readonly RessourceACharges[],
  used: Readonly<Record<string, number>>,
  aubes: number,
  rng: Rng
): { used: Record<string, number>; jets: JetDeRecharge[] } {
  const next = { ...used };
  const jets: JetDeRecharge[] = [];
  for (const r of ressources) {
    if (r.recharge !== "dawn") continue;
    for (let i = 0; i < aubes; i += 1) {
      const depense = Math.min(r.max, next[r.key] ?? 0);
      if (depense <= 0) break;
      if (!r.recharge_amount) {
        next[r.key] = 0;
        break;
      }
      const tire = tirerRecharge(r.recharge_amount, rng);
      const rendu = Math.min(depense, tire);
      next[r.key] = depense - rendu;
      jets.push({ key: r.key, tire, rendu });
    }
  }
  return { used: next, jets };
}

export type IssueDerniereCharge =
  | { key: string; jet: number; issue: "intact" }
  | { key: string; jet: number; issue: "destroyed" }
  | { key: string; jet: number; issue: "mundane"; becomes: string };

/**
 * Le jet de la dernière charge : seulement si cette dépense vient de vider
 * l'objet (`avant` sous le maximum, `apres` à lui). Sinon `null`, sans dé.
 */
export function jetDeDerniereCharge(
  ressource: Pick<RessourceACharges, "key" | "max" | "last_charge">,
  avant: number,
  apres: number,
  rng: Rng
): IssueDerniereCharge | null {
  const regle = ressource.last_charge;
  if (!regle || avant >= ressource.max || apres < ressource.max) return null;
  const jet = rng.nextInt(regle.faces) + 1;
  if (jet > regle.at_most) return { key: ressource.key, jet, issue: "intact" };
  return regle.outcome === "mundane" ? { key: ressource.key, jet, issue: "mundane", becomes: regle.becomes } : { key: ressource.key, jet, issue: "destroyed" };
}
