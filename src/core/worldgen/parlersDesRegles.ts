import { LE_COMMUN, parlerDuPeuple } from "../rules/languesDesRegles";
import type { Parler, ParlersDeVille } from "./parlers";
import type { AbstractWorld } from "./world";

/**
 * V4-376 (`specs/societes.md` §1.10 ter) — les langues d'une ville au cran
 * « comme dans les règles » : le commun pour le commerce et la cour, et la
 * langue de chaque espèce qui y compte. L'histoire n'en sait rien : tout se
 * déduit de qui vit là et des routes de la carte. Module PUR.
 */

/** Une espèce compte dans une ville à partir de tant de centièmes de ses gens (choix maison). */
export const PART_VISIBLE = 5;
/** En dessous, un hameau (choix maison). */
export const AMES_D_UN_HAMEAU = 200;

export interface VilleDesRegles {
  /** Ses gens, en parts sur une échelle quelconque ; sans espèce connue, ce sont des humains : ils parlent le commun. */
  peoples: ReadonlyArray<{ share: number; species?: string | undefined; language?: Parler | undefined }>;
  population: number;
  /** Une route y passe, sur terre ou par la mer ; un sentier ne compte pas. */
  route: boolean;
}

export function parlersDeLaVilleSelonLesRegles(v: VilleDesRegles): ParlersDeVille {
  const total = v.peoples.reduce((s, p) => s + p.share, 0);
  const parts = new Map<string, { parler: Parler; part: number }>();
  for (const p of v.peoples) {
    const parler = parlerDuPeuple(p.species === undefined ? undefined : { key: p.species, language: p.language });
    parts.set(parler.key, { parler, part: (parts.get(parler.key)?.part ?? 0) + p.share });
  }
  // À égalité, le commun : c'est la langue de tout le monde.
  const [premier, ...autres] = [...parts.values()].sort((a, b) => b.part - a.part || Number(b.parler.key === LE_COMMUN.key) - Number(a.parler.key === LE_COMMUN.key) || (a.parler.key < b.parler.key ? -1 : 1));
  const people = premier?.parler ?? LE_COMMUN;
  const others = autres.filter((x) => x.parler.key !== LE_COMMUN.key && (100 * x.part) / total >= PART_VISIBLE).slice(0, 6);
  const dixiemes = (part: number) => Math.round((10 * part) / total);
  return {
    rules: 1,
    people,
    ...(premier && total > 0 ? { shares: [premier, ...others].map((x) => dixiemes(x.part)) } : {}),
    trade: LE_COMMUN,
    court: LE_COMMUN,
    ...(others.length > 0 ? { others: others.map((x) => x.parler) } : {}),
    ...(people.key !== LE_COMMUN.key && v.population < AMES_D_UN_HAMEAU && !v.route ? { isolated: 1 as const } : {}),
  };
}

/** Une route, sur terre ou par la mer, passe-t-elle par cette ville de la carte ? */
export const routeVers = (world: Pick<AbstractWorld, "links">, siteId: string): boolean => world.links.some((l) => l.kind !== "trail" && (l.a === siteId || l.b === siteId));
