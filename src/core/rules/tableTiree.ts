import type { Rng } from "../dice/rng";

/**
 * V4-114 (G4) — la table tirée : « le MJ décide » devenu un dé et des plages
 * en données (Confusion au d10, Sac à malices au d8). Le dé est lancé par le
 * serveur (règle 8) ; ce module ne sait rien de ce que porte une entrée
 * (un ordre, des effets) : il vérifie les plages et rend celle que le dé désigne.
 */

/** Une plage de faces, bornes comprises (« 2-6 »). */
export interface Plage {
  from: number;
  to: number;
}

/** Le plus grand dé d'une table : un d100. */
export const DE_DE_TABLE_MAX = 100;

/**
 * Les plages couvrent-elles chaque face du dé, une seule fois ? Rend la
 * phrase de l'erreur, ou `null` quand la table est bien formée.
 */
export function erreurDePlages(de: number, plages: readonly Plage[]): string | null {
  const vues = new Array<number>(de + 1).fill(0);
  for (const p of plages) {
    if (!Number.isInteger(p.from) || !Number.isInteger(p.to) || p.from < 1 || p.to > de || p.from > p.to) {
      return `La plage ${p.from}-${p.to} sort du d${de}.`;
    }
    for (let f = p.from; f <= p.to; f++) vues[f] = (vues[f] ?? 0) + 1;
  }
  for (let f = 1; f <= de; f++) {
    if (vues[f] === 0) return `La face ${f} du d${de} n'a pas d'entrée.`;
    if ((vues[f] ?? 0) > 1) return `La face ${f} du d${de} a plusieurs entrées.`;
  }
  return null;
}

/** Lance le dé de la table et rend l'entrée de sa face. Une table mal formée (aucune entrée pour la face) rend `null`. */
export function tirerSurTable<T extends Plage>(de: number, entrees: readonly T[], rng: Rng): { roll: number; entree: T | null } {
  const roll = rng.nextInt(de) + 1;
  return { roll, entree: entrees.find((e) => e.from <= roll && roll <= e.to) ?? null };
}
