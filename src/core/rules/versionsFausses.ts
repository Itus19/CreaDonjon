import type { SeededRng } from "../dice/rng";
import type { PlaceKind } from "../worldgen/archetypes";
import { DEMENTIS, OU_L_ON_TROUVE, RUMEURS_FAUSSES } from "@/src/i18n/parolesFr";

/**
 * V4-22 — La table des versions fausses : ce qu'un PNJ dit quand le moteur a
 * décidé qu'il ment. Partagée avec la conversation par sujets (V4-228,
 * `specs/module-joueur-et-solo.md` §B4.4). À graine fixe, le même PNJ redit
 * le même mensonge.
 *
 * Module PUR.
 */

/** Les lieux où l'on peut prétendre avoir vu quelqu'un. */
const LIEUX_PRETENDUS: readonly PlaceKind[] = ["home", "tavern", "temple", "market", "street"];

const tirer = <T>(rng: SeededRng, liste: readonly T[]): T => liste[rng.nextInt(liste.length)]!;

/** Où l'on prétend trouver quelqu'un : un autre lieu que le vrai, ou un démenti (une fois sur trois). */
export function fauxTemoignage(rng: SeededRng, p: { vrai: PlaceKind | null; moment: string }): string {
  if (rng.nextInt(3) === 0) return tirer(rng, DEMENTIS);
  return `${p.moment}, on trouve d'habitude cette personne ${OU_L_ON_TROUVE[tirer(rng, LIEUX_PRETENDUS.filter((l) => l !== p.vrai))]}.`;
}

/** Une rumeur fausse sur le personnage, que `dejaDites` ne contient pas ; `null` si toutes l'ont été. */
export function rumeurFausse(rng: SeededRng, dejaDites: ReadonlySet<string>): string | null {
  const neuves = RUMEURS_FAUSSES.filter((r) => !dejaDites.has(r));
  return neuves.length > 0 ? tirer(rng, neuves) : null;
}
