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

/** Le plus d'entrées d'une table : trente (un bit par entrée dans un entier sûr, pour le tirage sans remise). */
export const TABLE_ENTREES_MAX = 30;

/** V4-118 (H13) — la clé des usages où une table sans remise garde ce qui en est tiré. */
export function tableSansRemiseCle(label: string): string {
  return `table:${label}`;
}

/**
 * V4-118 (H13) — un jeu de cartes : le tirage sans remise. `masque` dit les entrées déjà tirées (un bit par rang).
 * Le dé ne désigne qu'une face d'une entrée qui reste : chaque face restante a la même chance, comme si l'on
 * relançait le dé sur une carte partie. Une entrée `returns` revient dans le jeu. Plus rien à tirer : `entree` nulle,
 * `roll` 0, et le jeu ne bouge pas.
 */
export function tirerSansRemise<T extends Plage & { returns?: true }>(de: number, entrees: readonly T[], masque: number, rng: Rng): { roll: number; entree: T | null; masque: number } {
  const faces: number[] = [];
  for (let f = 1; f <= de; f++) {
    const i = entrees.findIndex((e) => e.from <= f && f <= e.to);
    if (i >= 0 && (masque & (1 << i)) === 0) faces.push(f);
  }
  if (faces.length === 0) return { roll: 0, entree: null, masque };
  const roll = faces[rng.nextInt(faces.length)]!;
  const i = entrees.findIndex((e) => e.from <= roll && roll <= e.to);
  const entree = entrees[i]!;
  return { roll, entree, masque: entree.returns ? masque : masque | (1 << i) };
}
