import type { Segment } from "../schemas/entities/segments";
import type { OccupantPlaceType } from "../worldgen/occupants";
import { openedClues, type IntrigueState, type ResolvedClue } from "./progress";
import type { IntrigueTemplate, PERSON_STATES } from "./template";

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
const PLACE_TYPES: Record<NonNullable<ResolvedClue["place"]>, readonly PlaceKind[]> = {
  tavern: ["tavern", "inn"],
  temple: ["temple", "hermitage"],
  market: ["market"],
  work: ["workshop", "market", "barracks"],
  street: ["street"],
  home: ["home"],
};

/**
 * V3.2-116 — Ce que le moteur sait des lieux autour d'un indice : le logis
 * (`located_in`) et le travail (`works_at`) d'une personne, et les lieux qui
 * contiennent un lieu, du plus proche au plus lointain, sans la ville.
 */
export interface ClueWorld {
  homeOf: (person: string) => string | null;
  workOf: (person: string) => string | null;
  parentsOf: (placeId: string) => readonly string[];
}

/**
 * La page qui porte l'indice dès sa pose, quand elle est certaine : la
 * personne, ou le logis ou le travail de la personne près de qui il se
 * trouve. Sinon `null` : l'indice attend dans l'intrigue qu'on arrive dans un
 * lieu qui lui convient (`clueFitsArrival`). Il ne va jamais sur la ville :
 * un indice ne se dévoile qu'à portée des sens (décision de l'auteur, 29 novembre).
 */
export function clueTarget(clue: ResolvedClue, world: Pick<ClueWorld, "homeOf" | "workOf">): string | null {
  if (clue.person) return clue.person;
  if (clue.near && clue.place === "home") return world.homeOf(clue.near);
  if (clue.near && clue.place === "work") return world.workOf(clue.near);
  return null;
}

/** Le genre d'un lieu où l'on arrive : un type de la ville (taverne, temple…), une rue, un logis, ou rien de connu. */
export type PlaceKind = OccupantPlaceType | "street" | "home";

const OUTDOOR_WORDS: Record<string, "street" | "home"> = {
  rue: "street", ruelle: "street", venelle: "street", impasse: "street", quai: "street", place: "street", quartier: "street",
  faubourg: "street", allee: "street", avenue: "street", boulevard: "street", pont: "street", passage: "street",
  maison: "home", logis: "home", demeure: "home", domicile: "home", masure: "home", chaumiere: "home", appartement: "home", foyer: "home",
};

/** Une rue ou un logis, lu dans un nom ou un type écrit à la main (« Rue des Tanneurs », « Maison de Garin »). */
export function outdoorKindOf(text: string): "street" | "home" | null {
  const words = text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z]+/);
  for (const w of words) {
    const kind = OUTDOOR_WORDS[w];
    if (kind) return kind;
  }
  return null;
}

/**
 * V3.2-116 — Un indice en attente convient-il au lieu où l'on arrive ?
 * - le logis ou le travail d'une personne : ce lieu-là, et aucun autre ;
 * - une taverne, un temple, un marché, un lieu de travail sans personne : un lieu de ce type ;
 * - une rue près d'une personne : une rue qui contient son logis (ou son travail), ou du même quartier ;
 *   sans quartier connu pour elle, n'importe quelle rue de la ville.
 * Un indice sur une personne est déjà posé sur sa page : jamais ici.
 */
export function clueFitsArrival(clue: ResolvedClue, arrival: { id: string; kind: PlaceKind | null }, world: ClueWorld): boolean {
  if (clue.person || !clue.place) return false;
  if (clue.near && (clue.place === "home" || clue.place === "work")) return clueTarget(clue, world) === arrival.id;
  if (clue.place === "home") return false;
  if (arrival.kind === null || !PLACE_TYPES[clue.place].includes(arrival.kind)) return false;
  if (clue.place !== "street" || !clue.near) return true;
  const spot = world.homeOf(clue.near) ?? world.workOf(clue.near);
  const around = spot ? world.parentsOf(spot) : [];
  if (around.length === 0) return true;
  const parent = world.parentsOf(arrival.id)[0];
  return around.includes(arrival.id) || (parent !== undefined && around.includes(parent));
}

/**
 * V3.2-116 — Les indices à poser en arrivant dans un lieu : ceux des étapes
 * ouvertes des intrigues en cours, pas encore posés, qui conviennent au lieu.
 * Le libellé est celui de l'habillage s'il y en a un. `index` désigne
 * l'intrigue dans la liste reçue, pour noter où l'indice a été posé.
 */
export function cluesOnArrival(
  intrigues: readonly { state: IntrigueState; template: IntrigueTemplate }[],
  arrival: { id: string; kind: PlaceKind | null },
  world: ClueWorld,
): { index: number; seed: number; clue: ResolvedClue }[] {
  return intrigues.flatMap(({ state, template }, index) =>
    openedClues(state, template)
      .filter((clue) => state.placedClues?.[clue.key] === undefined && clueFitsArrival(clue, arrival, world))
      .map((clue) => ({ index, seed: state.seed, clue: { ...clue, label: state.dressing?.clues[clue.key] ?? clue.label } })),
  );
}

/** Les lieux qui contiennent un lieu (`part_of`), du plus proche au plus lointain, sans la ville ni au-delà, sans boucle. */
export function parentsWithin(placeId: string, edges: readonly { source_entity_id: string; target_entity_id: string }[], cityId: string): string[] {
  const out: string[] = [];
  let current = placeId;
  for (let i = 0; i < 6; i++) {
    const parent = edges.find((e) => e.source_entity_id === current)?.target_entity_id;
    if (!parent || parent === cityId || parent === placeId || out.includes(parent)) break;
    out.push(parent);
    current = parent;
  }
  return out;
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
const STATE_PHRASE: Record<(typeof PERSON_STATES)[number] | "released", string> = {
  dead: "A trouvé la mort",
  missing: "A disparu",
  imprisoned: "Est en prison",
  ruined: "A tout perdu",
  fled: "A fui la ville",
  // V4-241 : la fin d'une disparition ou d'une geôle (effet `release`).
  released: "A retrouvé la liberté",
};

/**
 * V3.2-109 (écart) — Le paragraphe qu'une intrigue écrit sur la fiche d'une
 * personne quand elle change durablement son sort (mort, prison, fuite…),
 * réservé au MJ : la fiche le dit sans relire les intrigues. L'état lui-même
 * se relit toujours des intrigues (règle 16) ; ce paragraphe est la trace
 * narrative. Son identifiant vient de l'intrigue, de l'état et de la
 * personne : le reposer ne le double pas, et il ne passe jamais pour un indice.
 */
export function stateSegment(intrigueSeed: number, person: string, state: (typeof PERSON_STATES)[number] | "released", intrigueName: string, dateLabel: string | null): Segment {
  const when = dateLabel ? `, ${dateLabel}` : "";
  return {
    id: `intrigue-${intrigueSeed}-etat-${state}-${person}`,
    blockType: "paragraph",
    visibility: { level: "gm", scopeId: null },
    content: [{ t: "text", v: `${STATE_PHRASE[state]} (${intrigueName}${when}).` }],
    align: "left",
  };
}
