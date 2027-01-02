import { gendersFromPronounSets } from "../psyche/orientation";
import { infoboxValueText, zInfoboxBlockData } from "../schemas/blocks/infobox";
import { genreEcrit } from "../worldgen/traits";
import { zPronouns, type PronounSetKey, type Pronouns } from "./pronouns";

/** Un bloc d'une page, tel que la base le rend. */
export interface BlocDePage {
  block_type: string;
  data: unknown;
}

const PRONOMS_DU_GENRE = { feminine: "she", masculine: "he", neutral: "neutral" } as const satisfies Record<string, PronounSetKey>;

/**
 * V5-82 — Les pronoms d'une personne, d'après les blocs de SA page : ceux de
 * sa fiche, sinon ceux de la ligne « Genre » d'un encadré (ses traits, tirés
 * par le moteur, ou l'encadré d'une figure de l'histoire). `null` : rien ne le
 * dit, et on ne devine pas.
 */
export function pronomsDeLaPage(blocs: readonly BlocDePage[]): Pronouns | null {
  const fiche = zPronouns.safeParse((blocs.find((b) => b.block_type === "character")?.data as { pronouns?: unknown } | null | undefined)?.pronouns).data;
  if (fiche && (fiche.sets.length > 0 || fiche.custom)) return fiche;
  const genre = blocs
    .filter((b) => b.block_type === "infobox")
    .flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? [])
    .map((e) => genreEcrit(e.label, infoboxValueText(e.value)))
    .find((g) => g !== null);
  return genre ? { sets: [PRONOMS_DU_GENRE[genre]] } : null;
}

/** Femme ou homme, quand la page le dit sans hésiter : ce que lisent les familles et les unions. */
export function genreDeLaPage(blocs: readonly BlocDePage[]): "f" | "m" | undefined {
  const dits = gendersFromPronounSets(pronomsDeLaPage(blocs)?.sets ?? []);
  return dits.length === 1 && dits[0] !== "n" ? dits[0] : undefined;
}
