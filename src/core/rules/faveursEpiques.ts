import type { Rng } from "../dice/rng";
import type { ResolvedEffect } from "./triggers";

/**
 * V4-133 — les faveurs épiques du SRD jouées en code (celles que les briques
 * ne disent pas). Les autres sont en données : Visée infaillible et Destin
 * aiguillé (réactions sur un jet), Vision lucide (sens).
 */

export const FAVEUR_IRRESISTIBLE = "boon-of-irresistible-offense";
export const FAVEUR_MEMOIRE_MAGIQUE = "boon-of-spell-recall";
/** Entrechats dimensionnels : « aussitôt après avoir effectué l'action Attaque ou Magie ». */
export const FAVEUR_DEPLACEMENT_DIMENSIONNEL = "boon-of-dimensional-travel";

/** Défenses surmontées : les types dont la Résistance ne joue pas contre ces dégâts. */
export const RESISTANCES_SURMONTEES: readonly string[] = ["bludgeoning", "piercing", "slashing"];

/**
 * Frappe écrasante : sur un 20 au d20 de l'attaque, des dégâts en plus égaux à
 * la valeur de la caractéristique augmentée par le don (Force ou Dextérité,
 * clé de choix `boon-of-irresistible-offense.ability`). `vingt` : le d20
 * naturel de l'attaque vaut 20 ; un critique sur 19 (Champion) ou forcé par un
 * état (Paralysé au contact) n'en est pas un. Choix illisible : la plus haute des deux.
 */
export function frappeEcrasante(p: { vingt: boolean; choix: readonly string[] | undefined; valeurs: { str: number; dex: number } }): number {
  if (!p.vingt) return 0;
  const choisie = p.choix?.find((c): c is "str" | "dex" => c === "str" || c === "dex");
  return choisie ? p.valeurs[choisie] : Math.max(p.valeurs.str, p.valeurs.dex);
}

/** Incantation gratuite : un emplacement du 1er au 4e niveau, 1d4 ; égal au niveau, l'emplacement n'est pas dépensé. */
export function incantationGratuite(niveau: number, rng: Rng): { lance: boolean; d4: number | null; gratuit: boolean } {
  if (niveau < 1 || niveau > 4) return { lance: false, d4: null, gratuit: false };
  const d4 = rng.nextInt(4) + 1;
  return { lance: true, d4, gratuit: d4 === niveau };
}

/**
 * Ce que la Faveur d'attaque irrésistible ajoute aux dégâts d'une attaque qui
 * touche : la Frappe écrasante (sur un 20 au dé) et les types dont la Résistance ne
 * joue pas. Sans la faveur : rien.
 */
export function attaqueIrresistible(p: {
  choix: Readonly<Record<string, unknown>>;
  valeurs: { str: number; dex: number };
  vingt: boolean;
}): { bonus: number; ignore_resistance: readonly string[] } | null {
  if (!donPris(p.choix, FAVEUR_IRRESISTIBLE)) return null;
  // La clé de choix porte le chemin de la prise (`<choix>.feat.boon-of-irresistible-offense.ability`).
  const cle = Object.keys(p.choix).find((k) => k === `${FAVEUR_IRRESISTIBLE}.ability` || k.endsWith(`.${FAVEUR_IRRESISTIBLE}.ability`));
  const brut = cle ? p.choix[cle] : undefined;
  const choix = Array.isArray(brut) ? brut.filter((c): c is string => typeof c === "string") : undefined;
  return { bonus: frappeEcrasante({ vingt: p.vingt, choix, valeurs: p.valeurs }), ignore_resistance: RESISTANCES_SURMONTEES };
}

/** Un don pris par un choix (Faveur épique, Polyvalent, don de niveau) : sa clé figure parmi les réponses. */
export function donPris(choix: Readonly<Record<string, unknown>>, don: string): boolean {
  return Object.values(choix).some((v) => Array.isArray(v) && v.includes(don));
}

/** Défenses surmontées : les dégâts infligés à `cible` ignorent la Résistance aux types physiques. */
export function surmonterLesResistances(effects: readonly ResolvedEffect[], cible: string): ResolvedEffect[] {
  return effects.map((e) => (e.action === "deal_damage" && e.who === cible ? { ...e, ignore_resistance: RESISTANCES_SURMONTEES } : e));
}

/**
 * Mémoire magique, Incantation gratuite, pour un personnage : sans la faveur ou hors des emplacements 1 à 4, null ;
 * sinon le d4 (dé du serveur), si l'emplacement est épargné, et la phrase du fait.
 */
export function memoireMagique(choix: Readonly<Record<string, unknown>>, niveau: number, rng: Rng): { gratuit: boolean; fait: string } | null {
  if (!donPris(choix, FAVEUR_MEMOIRE_MAGIQUE)) return null;
  const r = incantationGratuite(niveau, rng);
  if (!r.lance || r.d4 === null) return null;
  return {
    gratuit: r.gratuit,
    fait: r.gratuit
      ? `Mémoire magique : 1d4 = ${r.d4}, égal au niveau de l'emplacement : il n'est pas dépensé.`
      : `Mémoire magique : 1d4 = ${r.d4}, l'emplacement de niveau ${niveau} est dépensé.`,
  };
}
