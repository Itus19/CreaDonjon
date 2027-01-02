import { INTIMATE_AXES, NB_INTIMES, type IntimateAxis } from "./intime";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS, type NouvelleValeur } from "./valeurs";
import { lieuDe, type Lieu } from "./milieu";
import { MORES_AXES, NB_AXES, type MoresAxis } from "./moeurs";
import { liensPossibles } from "./liens";
import type { AbstractWorld } from "./world";

/**
 * V4-272 (`specs/societes.md` §1.2) — les mœurs de départ d'un peuple penchent
 * d'après la terre de son berceau et la vie de son espèce. Un penchant, jamais
 * une règle : il ne déplace un axe que d'un tiers de l'amplitude du tirage au
 * plus, et deux peuples du désert restent différents.
 *
 * Ne lit que le monde abstrait (biome, climat, altitude, côte, liens, espèce) :
 * toute carte, importée ou générée, le remplit. Une ville dont la carte ne dit
 * pas le climat ne compte pas dans le berceau ; un peuple sans berceau connu
 * ni espèce n'a aucun penchant (le tirage d'avant V4-272).
 */

/** Ce que le milieu et l'espèce peuvent dire d'un berceau, chacun de −1 à 1. */
export type Signe = "chaleur" | "rudesse" | "cote" | "isolement" | "longevite";

/**
 * La table des penchants : de quel signe, vers quel axe, de combien (en unités
 * du tirage, qui va de −0,8 à 0,8). Donnée, à régler par l'auteur ; les
 * valeurs de V4-269 (parenté, sacrifice, commerce, nature…) sont à la fin
 * depuis V4-270.
 */
export const PENCHANTS_DU_MILIEU: ReadonlyArray<{ signe: Signe; axe: MoresAxis | IntimateAxis | NouvelleValeur; poids: number }> = [
  // Le chaud montre le corps, le froid le couvre : la pudeur se lit sur le plaisir (`usagesDeLIntime`).
  { signe: "chaleur", axe: "pleasure", poids: 0.25 },
  // Une terre rude (désert, grand froid, haute montagne) oblige à s'entraider.
  { signe: "rudesse", axe: "mutual_aid", poids: 0.25 },
  // La côte accueille, l'isolement se méfie.
  { signe: "cote", axe: "openness", poids: 0.15 },
  { signe: "isolement", axe: "openness", poids: -0.2 },
  // Une longue vie garde la tradition.
  { signe: "longevite", axe: "novelty", poids: -0.25 },
  // V4-270 : les valeurs nouvelles (§1.2 de specs/societes.md). Le chaud montre le corps, le froid le couvre.
  { signe: "chaleur", axe: "modesty", poids: 0.25 },
  // Une terre rude apprend à se donner pour les siens ; la côte honore le négoce ; l'isolement serre la maison.
  { signe: "rudesse", axe: "sacrifice", poids: 0.2 },
  { signe: "cote", axe: "commerce", poids: 0.2 },
  { signe: "isolement", axe: "kinship", poids: 0.2 },
  // Une longue vie garde ses morts présents et ménage la terre.
  { signe: "longevite", axe: "ancestors", poids: 0.2 },
  { signe: "longevite", axe: "nature", poids: 0.2 },
];

/** Le plus qu'un penchant déplace un axe : un tiers de l'amplitude du tirage (0,8). */
export const PENCHANT_MAX = 0.8 / 3;

/** Les villes les plus grandes du peuple (ou, V5-81, les plus proches de son berceau quand il en a un), à défaut de leur date de fondation : celles qui comptent dans son berceau. */
export const VILLES_DU_BERCEAU = 5;

export interface PenchantDuPeuple {
  /** Un déplacement par axe des mœurs (`MORES_AXES`). */
  moeurs: number[];
  /** Un déplacement par axe de l'intime (`INTIMATE_AXES`). */
  intimes: number[];
  /** V4-270 : un déplacement par valeur nouvelle (`NOUVELLES_VALEURS`). */
  valeurs: number[];
}

const entre = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const RUDES = new Set(["hot_desert", "cold_desert", "tundra", "glacier"]);

/** Les signes d'un lieu (sans l'espèce) ; `liens` : le nombre de routes qui partent de la ville. */
export function signesDuLieu(lieu: Lieu, liens: number): Omit<Record<Signe, number>, "longevite"> {
  return {
    chaleur: Math.max(-1, Math.min(1, (lieu.T - 12) / 12)),
    rudesse: Math.max(RUDES.has(lieu.biome) ? 1 : 0, entre(lieu.altitude, 1_000, 2_400), entre(-lieu.T, 0, 8)),
    cote: lieu.cotiere ? 1 : 0,
    isolement: liens === 0 ? 1 : liens === 1 ? 0.5 : 0,
  };
}

/** De −1 à 1 : une vie humaine ne pèse rien, cinq siècles et plus pèsent tout. */
export const longeviteDe = (lifespan: number | undefined): number => (lifespan === undefined ? 0 : entre(lifespan, 100, 500));

/**
 * Le penchant d'un peuple, d'après les signes moyens de son berceau (`null` :
 * aucun climat connu) et la vie de son espèce.
 */
export function penchantDuMilieu(berceau: Omit<Record<Signe, number>, "longevite"> | null, lifespan?: number): PenchantDuPeuple {
  const signes: Record<Signe, number> = { chaleur: 0, rudesse: 0, cote: 0, isolement: 0, ...(berceau ?? {}), longevite: longeviteDe(lifespan) };
  const moeurs = new Array<number>(NB_AXES).fill(0);
  const intimes = new Array<number>(NB_INTIMES).fill(0);
  const valeurs = new Array<number>(NB_NOUVELLES_VALEURS).fill(0);
  for (const { signe, axe, poids } of PENCHANTS_DU_MILIEU) {
    const m = (MORES_AXES as readonly string[]).indexOf(axe);
    const x = (INTIMATE_AXES as readonly string[]).indexOf(axe);
    if (m >= 0) moeurs[m] += poids * signes[signe];
    else if (x >= 0) intimes[x] += poids * signes[signe];
    else valeurs[(NOUVELLES_VALEURS as readonly string[]).indexOf(axe)] += poids * signes[signe];
  }
  const borne = (v: number) => Math.max(-PENCHANT_MAX, Math.min(PENCHANT_MAX, v)) || 0;
  return { moeurs: moeurs.map(borne), intimes: intimes.map(borne), valeurs: valeurs.map(borne) };
}

/**
 * Le penchant de chaque peuple du monde, dans l'ordre donné (`peupleIds`) : la
 * moyenne des signes de ses `VILLES_DU_BERCEAU` plus grandes villes dont la
 * carte dit le climat, pondérée par leur population.
 */
export function penchantsDesPeuples(world: AbstractWorld, peupleIds: readonly string[]): PenchantDuPeuple[] {
  const liens = new Map<string, number>();
  for (const l of liensPossibles(world)) {
    liens.set(l.a, (liens.get(l.a) ?? 0) + 1);
    liens.set(l.b, (liens.get(l.b) ?? 0) + 1);
  }
  return peupleIds.map((id) => {
    const culture = world.cultures.find((c) => c.id === id);
    const berceau = world.sites
      .filter((s) => s.cultureId === id && s.settlement.climate?.mean_temp_c !== undefined)
      .sort((a, b) => (culture?.cradleSiteId === undefined ? 0 : (a.cradleEffortKm ?? Infinity) - (b.cradleEffortKm ?? Infinity)) || (b.mapPopulation ?? b.settlement.population) - (a.mapPopulation ?? a.settlement.population) || (a.id < b.id ? -1 : 1))
      .slice(0, VILLES_DU_BERCEAU);
    let total = 0;
    const somme = { chaleur: 0, rudesse: 0, cote: 0, isolement: 0 };
    for (const s of berceau) {
      const poids = Math.max(1, s.mapPopulation ?? s.settlement.population);
      const signes = signesDuLieu(lieuDe({ biome: s.settlement.biome, climate: s.settlement.climate }), liens.get(s.id) ?? 0);
      for (const k of Object.keys(somme) as (keyof typeof somme)[]) somme[k] += poids * signes[k];
      total += poids;
    }
    const moyenne = total > 0 ? { chaleur: somme.chaleur / total, rudesse: somme.rudesse / total, cote: somme.cote / total, isolement: somme.isolement / total } : null;
    return penchantDuMilieu(moyenne, culture?.species?.lifespan);
  });
}
