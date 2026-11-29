import type { Segment } from "../schemas/entities/segments";
import type { OccupantPlaceType } from "../worldgen/occupants";
import type { ResolvedClue } from "./progress";
import type { PERSON_STATES } from "./template";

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

/** Ce qu'un état durable dit d'une personne, en tournure épicène. */
const STATE_PHRASE: Record<(typeof PERSON_STATES)[number], string> = {
  dead: "A trouvé la mort",
  missing: "A disparu",
  imprisoned: "Est en prison",
  ruined: "A tout perdu",
  fled: "A fui la ville",
};

/**
 * V3.2-109 (écart) — Le paragraphe qu'une intrigue écrit sur la fiche d'une
 * personne quand elle change durablement son sort (mort, prison, fuite…),
 * réservé au MJ : la fiche le dit sans relire les intrigues. L'état lui-même
 * se relit toujours des intrigues (règle 16) ; ce paragraphe est la trace
 * narrative. Son identifiant vient de l'intrigue, de l'état et de la
 * personne : le reposer ne le double pas, et il ne passe jamais pour un indice.
 */
export function stateSegment(intrigueSeed: number, person: string, state: (typeof PERSON_STATES)[number], intrigueName: string, dateLabel: string | null): Segment {
  const when = dateLabel ? `, ${dateLabel}` : "";
  return {
    id: `intrigue-${intrigueSeed}-etat-${state}-${person}`,
    blockType: "paragraph",
    visibility: { level: "gm", scopeId: null },
    content: [{ t: "text", v: `${STATE_PHRASE[state]} (${intrigueName}${when}).` }],
    align: "left",
  };
}

/** Au plus tant de niveaux au-dessus du lieu (la pièce, le quartier, la ville). */
const MAX_PLACE_LEVELS = 3;

/** Le lieu, puis ceux qui le contiennent (`part_of`), du plus proche au plus lointain, sans boucle. */
export function placeAndAncestors(placeId: string, edges: readonly { source_entity_id: string; target_entity_id: string }[]): string[] {
  const out = [placeId];
  let current = placeId;
  for (let i = 0; i < MAX_PLACE_LEVELS; i++) {
    const parent = edges.find((e) => e.source_entity_id === current)?.target_entity_id;
    if (!parent || out.includes(parent)) break;
    out.push(parent);
    current = parent;
  }
  return out;
}

/**
 * V3.2-109 (écart) — Fouiller un lieu sans cible : le lieu lui-même s'il
 * cache encore quelque chose, sinon le plus proche de ceux qui le
 * contiennent et cachent encore quelque chose (un indice posé sur la ville se
 * trouve depuis un de ses quartiers). Rien nulle part : le lieu, pour que la
 * fouille dise « rien trouvé » comme d'habitude.
 */
export function placeToSearch(candidates: readonly { id: string; marks: readonly string[] }[], known: ReadonlyMap<string, ReadonlySet<string>>): string | null {
  const withHidden = candidates.find((c) => c.marks.some((m) => !(known.get(c.id)?.has(m) ?? false)));
  return withHidden?.id ?? candidates[0]?.id ?? null;
}
