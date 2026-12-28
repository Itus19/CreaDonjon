import type { AbstractWorld } from "../world";
import type { HistoryEvent } from "./simulate";
import { mondeDeLaPartieDe } from "./absence";
import { graineDeLAnnee, rngOf } from "./sim/couches";
import { stepClimat } from "./sim/climat";
import { catastrophesDeLaSaison, porterUnFleau, tiragesDeRegion } from "./sim/catastrophes";
import { recolteDeLaSaison, travailRecoltes } from "./sim/recoltes";
import { natureAuRang, natureDeLaSaison } from "./sim/nature";
import { vivreUneSaison } from "./sim/population";
import { appliquerLesFaits, relierLesGreniers, type FaitQuiPese } from "./sim/faits";
import { indexerMonde } from "./sim/monde";
import { poserLesTerres } from "./sim/terres";
import { depuisInstantane, versInstantane, type SimSnapshot } from "./sim/instantane";
import { importanceOf, type Cause, type SimEvent } from "./sim/journal";

/**
 * V3.2-201 (spec §8, §12.7, lignes directrices) — le rattrapage à la saison
 * d'une ville où le personnage arrive. Loin de lui, le monde n'avance qu'à
 * l'année (V3.2-196) ; à son arrivée, la ville vit les saisons entières de
 * l'année en cours écoulées depuis sa dernière simulation (`faitJusqua`),
 * la saison en cours non comprise.
 *
 * Seules les couches locales passent : le climat de l'année (tiré d'avance,
 * le pas annuel le trouvera fait), les fléaux de la ville à leur saison, la
 * nourriture à l'automne et l'hiver, le gibier du pays à l'automne, la vie de la ville (croître, mourir).
 * Les faits du monde (guerres, maîtres, règnes), les migrations, les séismes
 * et les éruptions restent au pas annuel : le rattrapage les lit, il ne les
 * décide pas. Il ne touche à aucune autre ville ; le pas annuel suivant ne
 * fait pour elle que le reste de l'année, sans retirer ce qui a été écrit.
 *
 * Mêmes tirages que le pas annuel (graine de la couche et de l'année, ville,
 * rang) : même ville, même date, même rattrapage ; revenir le lendemain ne
 * tire rien de neuf. Pur et déterministe.
 */

export const SAISONS = ["printemps", "ete", "automne", "hiver"] as const;
export type Saison = (typeof SAISONS)[number];

/** Ce que la ville a vécu pendant le rattrapage, pour le récit de l'arrivée (V3.2-201, PR 2). */
export interface ChangementsDuRattrapage {
  siteId: string;
  /** Les saisons rattrapées (0 : rien à faire). */
  saisons: number;
  populationAvant: number;
  populationApres: number;
  /** Les fléaux de la ville, dans l'ordre : `flood`, `fire`, `locusts`, `storm`, `epidemic`. */
  fleaux: Array<{ annee: number; saison: Saison; genre: string; part: number }>;
  /** La famine de l'automne : elle commence, elle dure, ou rien. */
  famine: "commence" | "dure" | null;
  /** V4-79 — le gibier et les prédateurs du pays, en dixièmes (`null` : comme à l'ordinaire, ou rien de rattrapé). */
  nature: [number, number] | null;
  /** La ville est malade au moment de l'arrivée. */
  malade: boolean;
}

export function rattraper(p: {
  instantane: SimSnapshot;
  world: AbstractWorld;
  siteId: string;
  /** La date d'arrivée : l'année du calendrier et la saison (0 : printemps, 3 : hiver). */
  jusqua: { annee: number; saison: number };
  graineDePartie: number;
  /** V4-220 — les faits de la partie en attente : la ville vit les siens, les autres attendent le pas annuel. */
  faits?: readonly FaitQuiPese[];
}): { instantane: SimSnapshot; changements: ChangementsDuRattrapage; events: SimEvent[] } {
  const state = depuisInstantane(p.instantane);
  const n = state.sites.length;
  const i = state.sites.findIndex((s) => s.id === p.siteId);
  const year = state.year;
  const rien = (pop: number): ChangementsDuRattrapage => ({ siteId: p.siteId, saisons: 0, populationAvant: pop, populationApres: pop, fleaux: [], famine: null, nature: null, malade: i >= 0 && state.catastrophes.maladeJusqua[i] !== null });
  if (i < 0 || !state.sites[i]!.founded) return { instantane: p.instantane, changements: rien(0), events: [] };

  state.rattrapage ??= { faitJusqua: new Array<number>(n).fill(0), frappes: [] };
  const r = state.rattrapage;
  // Seule l'année que le monde doit encore vivre se rattrape : au-delà, c'est au pas annuel de passer.
  const cible = Math.min(p.jusqua.annee * 4 + Math.max(0, Math.min(3, p.jusqua.saison)), (year + 1) * 4);
  const depuis = Math.max(r.faitJusqua[i] ?? 0, year * 4);
  const avant = state.population.pop[i]!;
  if (cible <= depuis) return { instantane: p.instantane, changements: rien(avant), events: [] };

  const world = mondeDeLaPartieDe(p.world, p.graineDePartie);
  const monde = indexerMonde(world);
  poserLesTerres(state, monde);
  const events: SimEvent[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => events.push({ ...event, importance: importanceOf(event), ...(cause?.kind === "personnage" || cause?.kind === "vie_du_monde" ? { cause } : {}) });

  // V4-220 : ce que la partie a changé dans cette ville, avant de vivre ses saisons.
  const effets = appliquerLesFaits(state, year, p.faits ?? [], monde, emit, i);

  // Le climat de l'année, tiré d'avance (§12.7) : le pas annuel le trouvera fait.
  stepClimat(state, year, rngOf(world.seed, "climat", year), monde, emit);
  const regions = tiragesDeRegion(state, rngOf(world.seed, "catastrophes", year), monde);
  const graineCatastrophes = graineDeLAnnee(world.seed, "catastrophes", year);
  const graineRecoltes = graineDeLAnnee(world.seed, "recoltes", year);
  const travail = travailRecoltes(monde);

  const fleaux: ChangementsDuRattrapage["fleaux"] = [];
  let famine: ChangementsDuRattrapage["famine"] = null;
  for (let s = depuis; s < cible; s++) {
    const saison = s - year * 4;
    const coups = catastrophesDeLaSaison(state, year, saison, i, graineCatastrophes, regions, monde, emit);
    for (const [genre, part] of coups.fleaux) fleaux.push({ annee: year, saison: SAISONS[saison]!, genre, part: Math.round(part * 1000) / 1000 });
    const avaitFaim = state.recoltes.famineDebut[i] !== null;
    const commence = recolteDeLaSaison(state, year, saison, i, graineRecoltes, monde, travail);
    if (saison === 2) famine = commence ? "commence" : avaitFaim && state.recoltes.famineDebut[i] !== null ? "dure" : null;
    relierLesGreniers(state, effets.greniers, monde);
    natureDeLaSaison(state, monde, i, saison);
    let morts = coups.morts;
    const porte = s === depuis ? effets.fleaux.get(i) : undefined;
    if (porte && state.catastrophes.maladeJusqua[i] === null) {
      const part = porterUnFleau(state, year, graineCatastrophes, i, porte);
      morts = 1 - (1 - morts) * (1 - part);
      fleaux.push({ annee: year, saison: SAISONS[saison]!, genre: "epidemic", part: Math.round(part * 1000) / 1000 });
    }
    vivreUneSaison(state, year, i, monde, morts);
  }
  r.faitJusqua[i] = cible;

  return {
    instantane: versInstantane(state),
    changements: {
      siteId: p.siteId,
      saisons: cible - depuis,
      populationAvant: avant,
      populationApres: state.population.pop[i]!,
      fleaux,
      famine,
      nature: state.nature ? natureAuRang(state.nature, i) : null,
      malade: state.catastrophes.maladeJusqua[i] !== null,
    },
    events,
  };
}
