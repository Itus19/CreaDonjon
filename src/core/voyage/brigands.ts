import { SeededRng } from "../dice/rng";
import type { RegimeValues } from "../worldgen/regime";
import { deriveSeed } from "../worldgen/seed";

/**
 * V3.2-234 (ADR 0139) — Ce que font des brigands qui barrent la route.
 *
 * Choix de l'auteur (7 décembre) : « cela dépend de leur cruauté et de leur
 * détermination, cela peut être soit l'un soit l'autre ». Chaque bande tire
 * donc, à graine fixe, une cruauté et une détermination (0 à 100) que le
 * régime infléchit : le crime rend plus cruel, la misère plus déterminé, la
 * poigne du pouvoir plus prudent. Une bande cruelle attaque d'emblée ; les
 * autres exigent une part de la bourse. Au refus, une bande déterminée se
 * bat ; une bande hésitante peut reculer devant un personnage qui
 * l'intimide. Le moteur décide de tout (règle 8). Fonctions pures.
 */

export interface HumeurDeBande {
  cruaute: number;
  determination: number;
}

/** Au-delà, la bande attaque sans rien demander. */
export const SEUIL_CRUAUTE = 70;
/** Au-delà, un refus mène toujours au combat. */
export const SEUIL_DETERMINATION = 55;

const borne = (v: number) => Math.round(Math.min(100, Math.max(0, v)));

export function humeurDeLaBande(seed: number, regime: RegimeValues | null): HumeurDeBande {
  const rng = new SeededRng(deriveSeed(seed, "humeur-de-bande"));
  const r = regime ?? { crime: 0, prosperity: 0, grip: 0 };
  // Deux dés de 0 à 50 : une bande moyenne autour de 50, les extrêmes plus rares.
  const cruaute = rng.nextInt(51) + rng.nextInt(51) + (r.crime ?? 0) * 0.2 - (r.grip ?? 0) * 0.1;
  const determination = rng.nextInt(51) + rng.nextInt(51) - (r.prosperity ?? 0) * 0.2;
  return { cruaute: borne(cruaute), determination: borne(determination) };
}

export type PremierGeste = "attaque" | "racket";

export const premierGeste = (h: HumeurDeBande): PremierGeste => (h.cruaute >= SEUIL_CRUAUTE ? "attaque" : "racket");

/** La part de la bourse exigée : d'un quart (bande hésitante) à toute la bourse (bande résolue et cruelle), par quarts. */
export function partExigee(h: HumeurDeBande): 0.25 | 0.5 | 0.75 | 1 {
  const x = (h.determination + h.cruaute) / 200;
  return x >= 0.75 ? 1 : x >= 0.55 ? 0.75 : x >= 0.35 ? 0.5 : 0.25;
}

export const PART_FR: Record<0.25 | 0.5 | 0.75 | 1, string> = { 0.25: "le quart de sa bourse", 0.5: "la moitié de sa bourse", 0.75: "les trois quarts de sa bourse", 1: "toute sa bourse" };

/** Le DD d'Intimidation pour faire reculer une bande hésitante ; `null` : elle ne recule pas. */
export function ddPourLesFaireReculer(h: HumeurDeBande): number | null {
  return h.determination >= SEUIL_DETERMINATION ? null : 10 + Math.round(h.determination / 10);
}

/** Les pièces de cuivre exigées sur une bourse donnée. */
export const cuivreExige = (h: HumeurDeBande, bourseCp: number): number => Math.floor(bourseCp * partExigee(h));

/** Ce que le joueur écrit face au racket : payer, refuser (ou passer outre), attaquer ; `null` : rien de tout cela. */
export type ReponseAuRacket = "payer" | "refuser" | "attaquer";

const PAYER = /\b(je|on|nous) (paie|paye|payons|donne|donnons|leur donne|leur tends?|tends?|c[eè]de|c[eé]dons|jette ma bourse|lance ma bourse)\b|\bj'(ob[eé]is|accepte)\b/;
const ATTAQUER = /\b(j'attaque|on attaque|nous attaquons|je frappe|je d[eé]gaine|je tire (mon|ma|l')|je charge|je bande mon arc|je lance un sort)\b/;
const REFUSER = /\b(je refuse|on refuse|nous refusons|jamais|je ne (paierai|donnerai) rien|je passe|je force le passage|je reprends la route|je continue|je les ignore|je les menace|j'intimide|je fuis|je m'enfuis)\b|^non\b/;

export function reponseAuRacket(texte: string): ReponseAuRacket | null {
  const t = texte.toLowerCase().replace(/[«»"“”]/g, " ").trim();
  if (ATTAQUER.test(t)) return "attaquer";
  if (PAYER.test(t)) return "payer";
  if (REFUSER.test(t)) return "refuser";
  return null;
}
