import type { ArmorData } from "./srdMapping";

/**
 * V3.2-62 (ADR 0120) — Ce qu'on devine de la fiche d'un PNJ sans jet.
 *
 * **La classe d'armure, estimée d'après l'armure vue** (règles 2024) : une
 * armure lourde fixe la CA, la Dextérité ne compte pas ; une intermédiaire
 * ajoute la Dextérité jusqu'à +2 ; une légère, ou pas d'armure (10), toute la
 * Dextérité. Tant que la Dextérité n'est pas connue, l'estimation reste une
 * fourchette (`max: null` : « 11 + ? »). Un bouclier ajoute sa valeur. Une
 * CA découverte (une attaque l'a montrée, un jet de Perception) l'emporte.
 *
 * **La bourse en mots** tant qu'on ne l'a pas comptée.
 *
 * Module PUR.
 */

export interface CaEstimee {
  min: number;
  /** `null` : la Dextérité, inconnue, peut l'élever sans borne connue. */
  max: number | null;
}

export function caEstimee(p: { armures: readonly ArmorData[]; dexMod?: number; acConnue?: number }): CaEstimee {
  if (p.acConnue !== undefined) return { min: p.acConnue, max: p.acConnue };
  const bouclier = p.armures.filter((a) => a.category === "Shield").reduce((max, a) => Math.max(max, a.base), 0);
  const corps = p.armures.filter((a) => a.category !== "Shield");
  // La plus solide des armures vues, à Dextérité nulle.
  const portee = corps.reduce<ArmorData | null>((best, a) => (best === null || a.base > best.base ? a : best), null);
  const base = (portee?.base ?? 10) + bouclier;
  if (portee && !portee.dexBonus) return { min: base, max: base };
  const plafond = portee?.category === "Medium" ? 2 : null;
  if (p.dexMod !== undefined) {
    const dex = plafond === null ? p.dexMod : Math.min(p.dexMod, plafond);
    return { min: base + dex, max: base + dex };
  }
  return { min: base, max: plafond === null ? null : base + plafond };
}

/** « 18 », « 13 à 15 », « 11 + ? ». */
export function texteCa(ca: CaEstimee): string {
  if (ca.max === null) return `${ca.min} + ?`;
  return ca.min === ca.max ? `${ca.min}` : `${ca.min} à ${ca.max}`;
}

/** La bourse vue, sans la compter : en pièces de cuivre, quatre mots. */
export function bourseEnMots(cuivre: number): "vide" | "maigre" | "bien garnie" | "rebondie" {
  if (cuivre <= 0) return "vide";
  if (cuivre < 100) return "maigre";
  if (cuivre < 1000) return "bien garnie";
  return "rebondie";
}
