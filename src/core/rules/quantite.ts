/** Les nombres écrits en lettres qu'une phrase de jeu emploie (durées, quantités). */
export const NOMBRES: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  quinze: 15,
  vingt: 20,
  trente: 30,
  quarante: 40,
  "quarante-cinq": 45,
  cinquante: 50,
  soixante: 60,
};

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
