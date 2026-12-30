import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { lieuDe } from "../milieu";
import { deriveSeed } from "../seed";
import { valeurDe, type Valeur } from "../valeurs";

/**
 * V4-270 (`specs/societes.md` §1.6) — ce que les formes culturelles partagent :
 * le peuple dont la ville suit les formes (le plus nombreux), la graine de ce
 * peuple, et un tirage pondéré à graine fixe. Tout se tire « une fois par
 * peuple » : deux villes du même peuple tirent la même chose. Module PUR.
 */

export type VilleDeCulture = Pick<SettlementBlockData, "seed" | "biome" | "climate" | "townFeatures" | "wealth" | "history_present">;

/** Le peuple le plus nombreux de la ville : celui dont elle suit les formes. */
export function peupleDeLaVille(ville: Pick<SettlementBlockData, "history_present">): { key: string; climat: number | null } | null {
  const p = [...(ville.history_present?.ancestry?.peoples ?? [])].sort((a, b) => b.share - a.share || a.key.localeCompare(b.key))[0];
  return p ? { key: p.key, climat: p.climate } : null;
}

/** La graine d'un peuple : celle du monde (`ancestry.seed`, la même dans toutes les villes) et sa clé ; sans peuple connu, la graine de la ville. */
export function graineDuPeuple(ville: Pick<SettlementBlockData, "seed" | "history_present">, etiquette: string): number {
  const p = peupleDeLaVille(ville);
  const monde = ville.history_present?.ancestry?.seed;
  return p && monde !== undefined ? deriveSeed(monde, "culture", p.key, etiquette) : deriveSeed(ville.seed, "culture", etiquette);
}

/** Un tirage dans [0, 1) à graine fixe. */
export const unAlea = (graine: number, ...parts: readonly (string | number)[]): number => (deriveSeed(graine, ...parts) % 100_000) / 100_000;

/** Tire une clé selon des poids (au moins un poids positif). */
export function tirerPondere<K extends string>(graine: number, etiquette: string, poids: Readonly<Record<K, number>>): K {
  const cles = Object.keys(poids) as K[];
  const total = cles.reduce((s, k) => s + Math.max(0, poids[k]), 0);
  let reste = unAlea(graine, etiquette) * total;
  for (const k of cles) {
    reste -= Math.max(0, poids[k]);
    if (reste < 0) return k;
  }
  return cles[cles.length - 1]!;
}

/** Tire `n` clés distinctes selon des poids. */
export function tirerPlusieurs<K extends string>(graine: number, etiquette: string, poids: Readonly<Record<K, number>>, n: number): K[] {
  const restants: Record<string, number> = { ...poids };
  const out: K[] = [];
  for (let k = 0; k < n && Object.values(restants).some((p) => p > 0); k++) {
    const c = tirerPondere(graine, `${etiquette}:${k}`, restants as Record<K, number>);
    out.push(c);
    restants[c] = 0;
  }
  return out;
}

/** Une valeur de la ville, zéro quand elle ne la porte pas (un monde plus ancien) : les formes s'y tirent sans pencher. */
export const v0 = (ville: Pick<SettlementBlockData, "history_present">, cle: Valeur): number => valeurDe(ville.history_present, cle) ?? 0;

/** La température moyenne du lieu (°C), celle du biome quand la carte ne la dit pas. */
export const temperatureDe = (ville: Pick<SettlementBlockData, "biome" | "climate">): number => lieuDe({ biome: ville.biome, ...(ville.climate ? { climate: ville.climate } : {}) }).T;
