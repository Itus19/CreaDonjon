import { z } from "zod";
import { basse, empriseHaute, haute, pouvoirsAuxMaisons, tient, type EtatDesFinances } from "./finances";
import { genresEgaux } from "./regimeAxes";

/**
 * V4-340 (`specs/societes.md` §7.5, ADR 0205) — qui porte les armes d'un État,
 * et qui les commande : deux axes déduits, jamais gardés. Chaque levée a son
 * coût, sa force et sa fidélité ; les nombres sont des choix maison.
 *
 * Module PUR.
 */

/** Des créatures ou des morts ; des asservis armés ; une caste ; des obligés d'un serment ; des compagnies ; des soldats payés ; tout adulte ; toute personne libre. */
export const LEVIES = ["raised", "slave_soldiers", "caste", "sworn", "mercenaries", "paid", "all_adults", "all_free"] as const;
export type Levy = (typeof LEVIES)[number];
/** Le capitaine qu'on paie ; un ordre militaire ; les grandes maisons ; des chefs élus ou éprouvés ; qui règne. */
export const COMMANDS = ["paymaster", "order", "houses", "captains", "ruler"] as const;
export type Command = (typeof COMMANDS)[number];

export interface RegimeDesArmes {
  levy: Levy;
  command: Command;
}
/** Le champ `arms` du bloc « Régime » d'une capitale : un axe écrit par le MJ l'emporte. */
export const zArmesEcrites = z.object({ levy: z.enum(LEVIES), command: z.enum(COMMANDS) }).partial().strict();

/** Un État l'arme en corps à partir de ce cinquième. */
const PART_QUI_S_ARME = 0.2;
/** Au-delà, qui n'aime pas la guerre paie quelqu'un pour la faire. */
const TRESOR_QUI_LOUE = 3;

function leveeDe(e: EtatDesFinances): Levy {
  if (e.puissanceRegne || e.leveLesMorts) return "raised";
  if (e.forme === "slave" || (e.asservis >= PART_QUI_S_ARME && e.regime.voice === "none")) return "slave_soldiers";
  if (e.forme === "castes" || (haute(e, "rank") && haute(e, "warlike"))) return "caste";
  if (pouvoirsAuxMaisons(e)) return "sworn";
  if (e.forme === "merchant" || (basse(e, "warlike") && e.tresor > TRESOR_QUI_LOUE)) return "mercenaries";
  if (e.traces.has("standing_army") || empriseHaute(e)) return "paid";
  // Là où les charges vont à un seul genre, les armes aussi.
  if (haute(e, "freedom") && genresEgaux(e.valeurs)) return "all_adults";
  return "all_free";
}

function commandementDe(e: EtatDesFinances, levy: Levy): Command {
  if (levy === "mercenaries") return "paymaster";
  if (tient(e, "military_order")) return "order";
  if (levy === "sworn" || levy === "caste") return "houses";
  if (e.regime.lawmaker === "assembly" || e.regime.selection === "election" || e.regime.selection === "trial") return "captains";
  return "ruler";
}

/** Le régime des armes d'un État. Un axe écrit par le MJ l'emporte, et le commandement se déduit d'après la levée écrite. */
export function regimeDesArmes(e: EtatDesFinances): RegimeDesArmes {
  const levy = e.armesEcrites?.levy ?? leveeDe(e);
  return { levy, command: e.armesEcrites?.command ?? commandementDe(e, levy) };
}

/** À qui cette armée obéit d'abord : la coutume ou l'assemblée ; qui la paie ; son contrat ; sa maison ; son rang ; son corps ; qui l'a levée. */
export const OBEISSANCES = ["commons", "payer", "contract", "house", "rank", "corps", "raiser"] as const;
export type Obeissance = (typeof OBEISSANCES)[number];

export interface RegleDeLevee {
  /** Ce qu'elle coûte par an, en années de recette. */
  paix: number;
  guerre: number;
  /** Le facteur de `forceDe`. */
  force: number;
  /** Au-delà de deux ans de guerre : les champs attendent. */
  forceLasse?: number;
  obeit: Obeissance;
}

export const REGLES_DE_LEVEE: Readonly<Record<Levy, RegleDeLevee>> = {
  raised: { paix: 0.3, guerre: 0.6, force: 1, obeit: "raiser" },
  slave_soldiers: { paix: 0.5, guerre: 1, force: 1.1, obeit: "corps" },
  caste: { paix: 0.4, guerre: 0.9, force: 1.1, obeit: "rank" },
  sworn: { paix: 0.2, guerre: 0.8, force: 0.9, obeit: "house" },
  mercenaries: { paix: 0.2, guerre: 1.4, force: 1.1, obeit: "contract" },
  // Les deux constantes de l'histoire d'aujourd'hui (`sim/economie.ts`) ; un essai tient les deux ensemble.
  paid: { paix: 0.6, guerre: 1.15, force: 1.1, obeit: "payer" },
  all_adults: { paix: 0.3, guerre: 1, force: 1, forceLasse: 0.8, obeit: "commons" },
  all_free: { paix: 0.3, guerre: 1, force: 1, forceLasse: 0.8, obeit: "commons" },
};
export const coutDeLArmee = (levy: Levy, enGuerre: boolean): number => (enGuerre ? REGLES_DE_LEVEE[levy].guerre : REGLES_DE_LEVEE[levy].paix);
