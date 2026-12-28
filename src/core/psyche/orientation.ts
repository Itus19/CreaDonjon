import { z } from "zod";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";

/**
 * V3.2-65 — L'orientation dans la personnalité (facette `intimacy` du bloc
 * `personality`, specs/vie-du-monde.md §10.1).
 *
 * Trois champs facultatifs : sexuelle et romantique (vers quels genres,
 * liste fermée de cases, « aucun » compris), relationnelle (liste fermée),
 * chacun avec un texte libre pour nuancer. Le moteur plafonne l'attirance
 * d'un PNJ envers un personnage qui n'entre dans aucune des deux premières :
 * elle ne dépasse pas la bande neutre.
 *
 * Le défaut d'un PNJ (décision de l'auteur, 29 novembre) : le champ reste
 * VIDE sur la fiche ; quand le moteur en a besoin, il le tire à graine fixe
 * (graine dérivée de l'identifiant de la fiche), toujours le même, sans rien
 * écrire. Le MJ peut le fixer à la main.
 *
 * Module PUR.
 */

/** Les genres d'attirance : féminin, masculin, neutre (non binaire). */
export const ATTRACTION_GENDERS = ["f", "m", "n"] as const;
export type AttractionGender = (typeof ATTRACTION_GENDERS)[number];

export const RELATIONAL_STYLES = ["monogamous", "open", "polyamorous", "solitary"] as const;
export type RelationalStyle = (typeof RELATIONAL_STYLES)[number];

const zNote = z.string().trim().max(200).default("");

/** `genders` à `null` : non précisé (tiré à graine fixe au besoin) ; `[]` : attiré·e par personne. */
const zAttraction = z.object({
  genders: z
    .array(z.enum(ATTRACTION_GENDERS))
    .max(ATTRACTION_GENDERS.length)
    .refine((g) => new Set(g).size === g.length, "Un genre apparaît deux fois.")
    .nullable()
    .default(null),
  note: zNote,
});

export const zOrientation = z.object({
  sexual: zAttraction.default({ genders: null, note: "" }),
  romantic: zAttraction.default({ genders: null, note: "" }),
  relational: z
    .object({ style: z.enum(RELATIONAL_STYLES).nullable().default(null), note: zNote })
    .default({ style: null, note: "" }),
});
export type Orientation = z.infer<typeof zOrientation>;

export const EMPTY_ORIENTATION: Orientation = {
  sexual: { genders: null, note: "" },
  romantic: { genders: null, note: "" },
  relational: { style: null, note: "" },
};

/**
 * Le genre d'une personne d'après ses jeux de pronoms (bloc `character`) :
 * « il, ils » masculin, « elle, elles » féminin, « iel » neutre. Plusieurs
 * jeux, plusieurs genres. Aucun jeu : on ne devine pas (ensemble vide).
 */
export function gendersFromPronounSets(sets: readonly string[]): AttractionGender[] {
  const out = new Set<AttractionGender>();
  for (const s of sets) {
    if (s === "he" || s === "they_masculine") out.add("m");
    else if (s === "she" || s === "they_feminine") out.add("f");
    else if (s === "neutral") out.add("n");
  }
  return ATTRACTION_GENDERS.filter((g) => out.has(g));
}

/** Vers qui, rapporté au genre de la personne. */
export type Penchant = "other" | "same" | "any" | "none";

/** Le penchant tiré, avant de savoir le genre de la personne : ce qui permet d'en juger sans le deviner. */
export function drawPenchant(seed: number, axis: "sexual" | "romantic"): Penchant {
  const roll = new SeededRng(deriveSeed(seed, "orientation", axis)).nextInt(100);
  return roll < 74 ? "other" : roll < 84 ? "same" : roll < 97 ? "any" : "none";
}

/**
 * Le tirage à graine fixe d'une attirance non précisée, d'après le genre de
 * la personne : surtout vers l'autre genre binaire, parfois vers le même,
 * parfois vers tous, rarement vers personne. Genre propre inconnu ou neutre :
 * `null`, on ne plafonne pas ce qu'on ne sait pas tirer.
 */
export function drawAttraction(ownGenders: readonly AttractionGender[], seed: number, axis: "sexual" | "romantic"): AttractionGender[] | null {
  if (ownGenders.length !== 1 || ownGenders[0] === "n") return null;
  const own = ownGenders[0];
  const other: AttractionGender = own === "f" ? "m" : "f";
  const byPenchant: Record<Penchant, AttractionGender[]> = { other: [other], same: [own], any: ["f", "m", "n"], none: [] };
  return byPenchant[drawPenchant(seed, axis)];
}

/** L'attirance retenue : celle de la fiche si elle est précisée, sinon le tirage. */
export function effectiveAttraction(
  orientation: Orientation | null | undefined,
  axis: "sexual" | "romantic",
  ownGenders: readonly AttractionGender[],
  seed: number
): AttractionGender[] | null {
  const set = orientation?.[axis].genders;
  return set ?? drawAttraction(ownGenders, seed, axis);
}

/** La borne haute de la bande neutre (`bandTierFor`) : au-delà, « intrigué·e ». */
export const ATTRACTION_CAP_OUTSIDE = 11;

/**
 * Le plafond de l'axe `attraction_repulsion` d'une personne envers une
 * cible. Sans plafond (100) quand on ne sait pas : attirance non tirable, ou
 * genre de la cible inconnu. Sinon, la cible doit entrer dans l'attirance
 * sexuelle OU romantique ; hors des deux, l'attirance reste neutre au plus.
 */
export function attractionCap(sexual: readonly AttractionGender[] | null, romantic: readonly AttractionGender[] | null, targetGenders: readonly AttractionGender[]): number {
  if (targetGenders.length === 0) return 100;
  if (sexual === null && romantic === null) return 100;
  const entre = (set: readonly AttractionGender[] | null) => set === null || targetGenders.some((g) => set.includes(g));
  // Un axe non tirable ne plafonne rien : il suffit que l'autre accepte.
  if (sexual === null) return entre(romantic) ? 100 : ATTRACTION_CAP_OUTSIDE;
  if (romantic === null) return entre(sexual) ? 100 : ATTRACTION_CAP_OUTSIDE;
  return entre(sexual) || entre(romantic) ? 100 : ATTRACTION_CAP_OUTSIDE;
}

export function capAttraction(value: number, cap: number): number {
  return Math.min(value, cap);
}

const GENDER_TEXT: Record<AttractionGender, string> = { f: "les femmes", m: "les hommes", n: "les personnes non binaires" };
const STYLE_TEXT: Record<RelationalStyle, string> = {
  monogamous: "exclusif·ve en couple",
  open: "en couple ouvert",
  polyamorous: "polyamoureux·se",
  solitary: "préfère vivre sans couple",
};

function attractionText(set: readonly AttractionGender[]): string {
  if (set.length === 0) return "personne";
  if (set.length === ATTRACTION_GENDERS.length) return "tout le monde";
  return set.map((g) => GENDER_TEXT[g]).join(" et ");
}

/**
 * Pour le narrateur (V3.2-65) : « attirance : les hommes ; sentiments : les
 * hommes ; exclusif·ve en couple ». Avec l'attirance tirée quand la fiche est
 * vide, puisque c'est elle que le moteur applique. `null` quand rien n'est sûr.
 */
export function orientationText(sexual: readonly AttractionGender[] | null, romantic: readonly AttractionGender[] | null, orientation: Orientation | null | undefined): string | null {
  const parts: string[] = [];
  if (sexual) parts.push(`attirance : ${attractionText(sexual)}`);
  if (romantic && (!sexual || attractionText(romantic) !== attractionText(sexual))) parts.push(`sentiments : ${attractionText(romantic)}`);
  const style = orientation?.relational.style;
  if (style) parts.push(STYLE_TEXT[style]);
  for (const note of [orientation?.sexual.note, orientation?.romantic.note, orientation?.relational.note]) if (note) parts.push(note);
  return parts.length > 0 ? parts.join(" ; ") : null;
}

/**
 * Ce que le moteur retient pour une personne : ses deux attirances, celles de
 * la fiche ou tirées à graine fixe (graine dérivée de son identifiant).
 */
export function attractionsOf(entityId: string, orientation: Orientation | null | undefined, ownPronounSets: readonly string[]): { sexual: AttractionGender[] | null; romantic: AttractionGender[] | null } {
  const own = gendersFromPronounSets(ownPronounSets);
  const seed = deriveSeed(0, entityId);
  return { sexual: effectiveAttraction(orientation, "sexual", own, seed), romantic: effectiveAttraction(orientation, "romantic", own, seed) };
}

/** V4-49 — les deux penchants d'une personne : ceux de sa fiche, sinon le même tirage que `attractionsOf`. */
export function penchantsOf(entityId: string, orientation: Orientation | null | undefined, ownPronounSets: readonly string[]): { sexual: Penchant; romantic: Penchant } {
  const own = gendersFromPronounSets(ownPronounSets);
  const de = (axis: "sexual" | "romantic"): Penchant => {
    const set = orientation?.[axis].genders;
    if (!set) return drawPenchant(deriveSeed(0, entityId), axis);
    if (set.length === 0) return "none";
    const same = set.some((g) => own.includes(g));
    return !same ? "other" : set.some((g) => !own.includes(g)) ? "any" : "same";
  };
  return { sexual: de("sexual"), romantic: de("romantic") };
}
