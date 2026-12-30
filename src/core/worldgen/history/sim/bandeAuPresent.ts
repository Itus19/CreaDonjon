import { SeededRng } from "../../../dice/rng";
import { REPAIRE_FR, REPAIRE_EN_RUINE_FR } from "../../../../i18n/bandesFr";
import { languesDuMonde, type Langue } from "../../langue";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import { nomDuChef, rangDuChef } from "./chefs";
import type { CauseDeBande, GenreDeBande } from "../../bandes";
import type { BandeSim, WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { bandeEntre, enMer } from "./territoires";

/**
 * V4-216 (specs/histoire-du-monde.md §13.4) — La bande telle que le jeu la
 * rencontre, relue de l'instantané : le même chef et le même repaire à chaque
 * fois, tirés de sa graine. Rien n'est gardé de plus.
 */
export interface BandeAuPresent {
  id: string;
  genre: GenreDeBande;
  cause: CauseDeBande;
  graine: number;
  effectif: number;
  /** Son chef, puis ceux qui prendraient sa suite s'il tombait. */
  chefs: string[];
  repaire: string;
  /** Sa ville d'origine, et les villes au bout des routes qu'elle tient. */
  villeId: string;
  ville: string;
  vers: string[];
}

const SUCCESSEURS = 2;

export function bandeAuPresent(world: AbstractWorld, monde: MondeSim, state: WorldSimState, b: BandeSim, langues: ReadonlyMap<string, Langue> = languesDuMonde(world)): BandeAuPresent {
  const lieux = [...world.sites, ...(world.freeSites ?? [])];
  const nom = (i: number) => lieux.find((s) => s.id === monde.siteIds[i])?.name ?? monde.siteIds[i];
  const cultureId = lieux.find((s) => s.id === monde.siteIds[b.origine])?.cultureId ?? null;
  const rang = rangDuChef(b, state.year);
  return {
    id: b.id,
    genre: b.genre,
    cause: b.cause,
    graine: b.graine,
    effectif: b.effectif,
    chefs: Array.from({ length: 1 + SUCCESSEURS }, (_, k) => nomDuChef(b.graine, rang + k, cultureId === null ? null : langues.get(cultureId))),
    repaire: repaireDe(monde, state, b, nom),
    villeId: monde.siteIds[b.origine],
    ville: nom(b.origine),
    vers: b.liens.map(nom),
  };
}

/** Le repaire : les ruines d'une ville déjà déserte quand la bande est née, s'il y en a dans la région, sinon une cache près de sa ville d'origine. */
function repaireDe(monde: MondeSim, state: WorldSimState, b: BandeSim, nom: (i: number) => string): string {
  const rng = new SeededRng(deriveSeed(b.graine, "repaire"));
  const ruines = enMer(b)
    ? []
    : monde.regionVilles[monde.region[b.origine]].filter((i) => !state.sites[i].founded && state.population.ruinee[i] !== null && state.population.ruinee[i]! <= b.naissance);
  if (ruines.length > 0) return REPAIRE_EN_RUINE_FR(nom(ruines[rng.nextInt(ruines.length)]));
  const caches = REPAIRE_FR[enMer(b) ? "mer" : "terre"];
  return caches[rng.nextInt(caches.length)](nom(b.origine));
}

/** La bande qui tient ce lien au présent (identifiants de la carte), ou `null`. */
export function bandeDuLien(world: AbstractWorld, monde: MondeSim, state: WorldSimState, a: string, b: string, mer: boolean): BandeAuPresent | null {
  const i = monde.siteIds.indexOf(a);
  const j = monde.siteIds.indexOf(b);
  const bande = i < 0 || j < 0 ? null : bandeEntre(state, i, j, mer);
  return bande === null ? null : bandeAuPresent(world, monde, state, bande);
}
