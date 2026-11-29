import type { Segment } from "../schemas/entities/segments";
import type { OccupantPlaceType } from "../worldgen/occupants";
import type { ResolvedClue } from "./progress";

/**
 * V3.2-109, étape 3 — Les indices d'une intrigue, posés avec les indices
 * déjà construits (V3.2-81, ADR 0122) : un paragraphe DISSIMULÉ sur une
 * page du wiki, avec sa difficulté. Un jet de Perception ou d'Investigation
 * réussi sur cette page (une personne, ou le lieu où l'on se trouve) le fait
 * découvrir (`facetsRevealedByCheck`) ; jusque-là il ne part jamais vers la
 * table (règles 5 et 6 : la visibilité du paragraphe est `gm`, et un
 * paragraphe dissimulé ne se lit qu'une fois découvert).
 *
 * Module PUR.
 */

/** Les paliers de difficulté, sur l'échelle du DMG : facile, moyen, difficile. */
export const CLUE_DC: Record<ResolvedClue["difficulty"], number> = { easy: 10, medium: 15, hard: 20 };

/** Les types de lieu de la ville qui conviennent à un indice posé dans un lieu. */
const PLACE_TYPES: Record<NonNullable<ResolvedClue["place"]>, readonly OccupantPlaceType[]> = {
  tavern: ["tavern", "inn"],
  temple: ["temple", "hermitage"],
  market: ["market"],
  work: ["workshop", "market", "barracks"],
  // La rue et une maison n'ont pas de page à elles : l'indice va sur la ville.
  street: [],
  home: [],
};

/** La page qui porte l'indice : la personne, un lieu du bon type dans la ville, sinon la ville. */
export function clueTarget(clue: ResolvedClue, places: readonly { id: string; type: OccupantPlaceType }[], cityId: string): string {
  if (clue.person) return clue.person;
  const types = clue.place ? PLACE_TYPES[clue.place] : [];
  for (const type of types) {
    const place = places.find((p) => p.type === type);
    if (place) return place.id;
  }
  return cityId;
}

/** Le paragraphe dissimulé d'un indice. Son identifiant vient de l'intrigue et de l'indice : le reposer ne le double pas. */
export function clueSegment(intrigueSeed: number, clue: Pick<ResolvedClue, "key" | "label" | "difficulty">): Segment & { concealed: { dc: number } } {
  return {
    id: `intrigue-${intrigueSeed}-${clue.key}`,
    blockType: "paragraph",
    visibility: { level: "gm", scopeId: null },
    content: [{ t: "text", v: clue.label }],
    align: "left",
    concealed: { dc: CLUE_DC[clue.difficulty] },
  };
}
