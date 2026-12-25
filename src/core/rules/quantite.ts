import { NOMBRES } from "./elapsed";

/** Au-delà, une faute de frappe plutôt qu'une commande ; la même borne que la route du tour. */
export const QUANTITE_MAX = 50;

const MOTS = Object.keys(NOMBRES).sort((a, b) => b.length - a.length).join("|");
/** Un nombre, puis au plus un petit mot (« deux autres », « trois beaux ») et un contenant (« deux sacs de »). */
const AVANT = new RegExp(`(?:^|[^\\p{L}\\d])(\\d{1,3}|${MOTS})\\s+(?:de\\s+)?(?:(?:autres?|gros(?:ses)?|petite?s?|beaux|belles|bons|bonnes|mes|ces|ses)\\s+)?(?:\\p{L}+\\s+(?:de\\s+|d['’]\\s*))?$`, "iu");
const TOUT = /(?:^|[^\p{L}])(?:tous|toutes|tout|toute)\s+(?:(?:le|la|les|mon|ma|mes|ce|cette|ces|l['’])\s*)?(?:\p{L}+\s+(?:de\s+|d['’]\s*))?$/iu;

/** V4-86 — combien, juste avant l'objet nommé : « deux sacs de sel », « 3 dagues », « tout le sel ». Un seul sans nombre écrit. */
export function quantiteAvant(texte: string, debut: number): number | "tout" {
  const avant = texte.slice(0, debut);
  if (TOUT.test(avant)) return "tout";
  const lu = AVANT.exec(avant)?.[1]?.toLowerCase();
  if (!lu) return 1;
  const n = /^\d/.test(lu) ? Number(lu) : (NOMBRES[lu] ?? 1);
  return Math.min(QUANTITE_MAX, Math.max(1, n));
}
