import { SeededRng } from "../dice/rng";
import { MONTAGNE_M, reliefDe } from "../economie/familles";
import { deriveSeed } from "../worldgen/seed";
import { liensPossibles } from "../worldgen/liens";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import type { Contree } from "./reserve";

/**
 * V4-101 (specs/faune-et-flore.md §3.9) — les terres perdues : zéro, une ou
 * deux contrées isolées où vivent encore les dinosaures du SRD. Tirées de la
 * graine du monde et du relief, jamais d'une carte fixe ; rien n'est stocké,
 * tout se recalcule. Pur.
 */
export type MondeDesOs = Pick<AbstractWorld, "seed" | "sites" | "links" | "possibleLinks">;
export type GenreDeTerrePerdue = "island" | "closed_valley" | "plateau";
export interface TerrePerdue {
  siteId: string;
  genre: GenreDeTerrePerdue;
}

/** Au-delà, trop de monde pour qu'une telle terre reste perdue. */
const POPULATION_MAX = 3_000;
/** Sur cent mondes : combien n'en ont aucune, puis combien une au plus. */
const SANS_AUCUNE = 40;
const UNE_AU_PLUS = 80;
/** Plus haut encore que la montagne : un plateau. */
const PLATEAU_M = MONTAGNE_M + 600;

const parTerre = (monde: Pick<MondeDesOs, "links" | "possibleLinks">, siteId: string) => liensPossibles(monde).filter((l) => l.kind !== "sea" && (l.a === siteId || l.b === siteId));

/** Ce qui isole cette contrée ; `null` : on y passe trop. */
function isolement(monde: MondeDesOs, s: WorldSite): GenreDeTerrePerdue | null {
  if (s.settlement.population > POPULATION_MAX || s.notable) return null;
  const chemins = parTerre(monde, s.id).length;
  const altitude = s.settlement.climate?.elevation_m;
  if (chemins === 0 && s.settlement.climate?.coastal) return "island";
  if (chemins > 1 || reliefDe(altitude) === "plaine") return null;
  return altitude! >= PLATEAU_M ? "plateau" : "closed_valley";
}

export function terresPerdues(monde: MondeDesOs): TerrePerdue[] {
  const candidates = [...monde.sites].sort((a, b) => a.id.localeCompare(b.id)).flatMap((s) => {
    const genre = isolement(monde, s);
    return genre ? [{ siteId: s.id, genre }] : [];
  });
  const rng = new SeededRng(deriveSeed(monde.seed, "nature:terres-perdues"));
  const de = rng.nextInt(100);
  const voulues = de < SANS_AUCUNE ? 0 : de < UNE_AU_PLUS ? 1 : 2;
  const choisies: TerrePerdue[] = [];
  while (choisies.length < voulues && candidates.length > 0) choisies.push(...candidates.splice(rng.nextInt(candidates.length), 1));
  return choisies;
}

/** La contrée, marquée si c'est une terre perdue : ses bêtes et ses pistes en dépendent (`vitIci`). */
export function avecSesBetesPerdues<C extends Contree | null>(contree: C, monde: MondeDesOs | null | undefined): C {
  return contree && monde && terresPerdues(monde).some((t) => t.siteId === contree.id) ? { ...contree, perdue: true } : contree;
}

const RUMEUR: Record<GenreDeTerrePerdue, (nom: string) => string> = {
  island: (nom) => `du côté de ${nom}, sur l'île, des marins jurent avoir vu des bêtes plus hautes que les arbres`,
  closed_valley: (nom) => `au fond de la vallée de ${nom}, des bêtes que personne ne sait nommer font trembler le sol`,
  plateau: (nom) => `sur le plateau de ${nom}, des bergers ont vu passer des ailes larges comme une voile`,
};

/** Ce qu'on raconte ici d'une terre perdue toute proche, par la route ou par la mer. */
export function rumeursDesTerresPerdues(monde: MondeDesOs, siteId: string): { siteId: string; nom: string; recit: string }[] {
  const voisines = new Set([siteId, ...liensPossibles(monde).flatMap((l) => (l.a === siteId ? [l.b] : l.b === siteId ? [l.a] : []))]);
  return terresPerdues(monde).flatMap((t) => {
    const nom = voisines.has(t.siteId) ? monde.sites.find((s) => s.id === t.siteId)?.name : undefined;
    return nom ? [{ siteId: t.siteId, nom, recit: RUMEUR[t.genre](nom) }] : [];
  });
}
