import { z } from "zod";

/**
 * V5-11 (§12.3) — ce que la scène garde d'une marche hors des routes : des
 * points du quadrillage, par pays (la ville dont c'est la campagne), à plat
 * `[i0, j0, i1, j1…]`. Le reste de ce qu'on connaît d'une contrée se recalcule.
 * Sans autre import, pour que la scène le lise sans tirer le monde.
 */
export const POINTS_PAR_PAYS = 400;
/** On garde un point tous les deux km : à 3 km à la ronde, la bande connue n'a pas de trou. */
const PAS_ENTRE_POINTS = 2;

export const zPasDansLaContree = z.record(z.string().min(1).max(200), z.array(z.number().int()).max(2 * POINTS_PAR_PAYS));
export type PasDansLaContree = z.infer<typeof zPasDansLaContree>;

/** Les pas de plus dans ce pays, sans redire un point déjà gardé ; au-delà du plafond, les plus anciens s'oublient. */
export function retenirLesPas(avant: PasDansLaContree | undefined, pays: string, cases: readonly { i: number; j: number }[]): PasDansLaContree | undefined {
  const deja = avant?.[pays] ?? [];
  const vus = new Set<string>();
  for (let k = 0; k < deja.length; k += 2) vus.add(`${deja[k]},${deja[k + 1]}`);
  const neufs = cases.filter((_, k) => k % PAS_ENTRE_POINTS === 0 || k === cases.length - 1).filter((p) => !vus.has(`${p.i},${p.j}`));
  if (neufs.length === 0) return avant;
  return { ...avant, [pays]: [...deja, ...neufs.flatMap((p) => [p.i, p.j])].slice(-2 * POINTS_PAR_PAYS) };
}

/** Les points gardés, tous pays confondus. */
export function pointsDesPas(pas: PasDansLaContree | undefined): { i: number; j: number }[] {
  return Object.values(pas ?? {}).flatMap((plat) => Array.from({ length: Math.floor(plat.length / 2) }, (_, k) => ({ i: plat[2 * k]!, j: plat[2 * k + 1]! })));
}
