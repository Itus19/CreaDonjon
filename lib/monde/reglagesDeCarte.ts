/**
 * V4-246 — les réglages d'un monde neuf, en mots. Ce qui n'est pas réglé
 * reste tiré de la graine par le générateur.
 */
export const REGLAGES_DE_CARTE = {
  etendue: ["petite", "moyenne", "grande"],
  terres: ["continent", "continents", "archipel", "ile"],
  etats: ["peu", "moyen", "beaucoup"],
} as const;

export type ReglagesDeCarte = { [R in keyof typeof REGLAGES_DE_CARTE]?: (typeof REGLAGES_DE_CARTE)[R][number] };

/** Milles par point de la carte : le générateur en tire de 1 à 5. */
const ECHELLES = { petite: 1, moyenne: 3, grande: 5 } as const;
/** Les modèles de relief d'Azgaar. */
const MODELES = { continent: "pangea", continents: "continents", archipel: "archipelago", ile: "highIsland" } as const;
/** Un plafond : une petite terre peut en porter moins. */
const ETATS = { peu: 4, moyen: 12, beaucoup: 25 } as const;

/** Les réglages sous les noms du générateur, tels qu'il les garde quand on les verrouille chez lui. */
export function verrousDuGenerateur({ etendue, terres, etats }: ReglagesDeCarte): Record<string, string | number> {
  return {
    ...(etendue && { distanceScale: ECHELLES[etendue] }),
    ...(terres && { template: MODELES[terres] }),
    ...(etats && { statesNumber: ETATS[etats] }),
  };
}

/** Deux jeux de réglages donnent-ils le même monde, à graine égale ? */
export function memesReglages(a: ReglagesDeCarte, b: ReglagesDeCarte): boolean {
  return JSON.stringify(verrousDuGenerateur(a)) === JSON.stringify(verrousDuGenerateur(b));
}
