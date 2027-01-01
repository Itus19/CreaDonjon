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
import { sitesWithinKm } from "../reveal";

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

/** V4-286 — les villes rattrapées au même pas : à quelques jours de route de celle du personnage, dix au plus. */
export const VOISINES_KM = 90;
export const VOISINES_MAX = 10;

/**
 * V4-286 — la ville du personnage d'abord, puis ses voisines par la route
 * (`sitesWithinKm`, les plus proches d'abord) : à trois jours de marche
 * (`VOISINES_KM`), au plus `VOISINES_MAX`. Une ville inconnue de la carte
 * n'a pas de voisines.
 */
export function villesAuMemePas(world: AbstractWorld, siteId: string): string[] {
  if (!world.sites.some((s) => s.id === siteId)) return [siteId];
  return [siteId, ...sitesWithinKm(world, siteId, VOISINES_KM).filter((v) => v.siteId !== siteId).slice(0, VOISINES_MAX).map((v) => v.siteId)];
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
  const r = rattraperLesVilles({ ...p, siteIds: [p.siteId] });
  return { instantane: r.instantane, changements: r.changements[0]!, events: r.events };
}

/**
 * V4-286 — plusieurs villes au même pas, en une lecture et une écriture de
 * l'instantané : l'état et l'index du monde sont faits une fois, le climat et
 * les tirages de région une fois. Chaque saison passe pour toutes les villes,
 * dans l'ordre de la carte, avant la suivante : l'ordre donné ne change rien,
 * et une épidémie qui gagne une voisine la gagne à sa saison. Chaque ville
 * garde sa propre date (`faitJusqua`) : une ville déjà à jour ne tire rien.
 * `changements` suit l'ordre de `siteIds`.
 */
export function rattraperLesVilles(p: {
  instantane: SimSnapshot;
  world: AbstractWorld;
  siteIds: readonly string[];
  jusqua: { annee: number; saison: number };
  graineDePartie: number;
  faits?: readonly FaitQuiPese[];
}): { instantane: SimSnapshot; changements: ChangementsDuRattrapage[]; events: SimEvent[] } {
  const state = depuisInstantane(p.instantane);
  const n = state.sites.length;
  const year = state.year;
  // Seule l'année que le monde doit encore vivre se rattrape : au-delà, c'est au pas annuel de passer.
  const cible = Math.min(p.jusqua.annee * 4 + Math.max(0, Math.min(3, p.jusqua.saison)), (year + 1) * 4);
  const faitJusqua = state.rattrapage?.faitJusqua;
  const villes = [...new Set(p.siteIds)]
    .map((id) => state.sites.findIndex((s) => s.id === id))
    .filter((i) => i >= 0 && state.sites[i]!.founded)
    .sort((a, b) => a - b)
    .map((i) => ({ i, depuis: Math.max(faitJusqua?.[i] ?? 0, year * 4), avant: state.population.pop[i]! }))
    .filter((v) => v.depuis < cible);
  const rien = (siteId: string): ChangementsDuRattrapage => {
    const i = state.sites.findIndex((s) => s.id === siteId);
    const pop = i >= 0 && state.sites[i]!.founded ? state.population.pop[i]! : 0;
    return { siteId, saisons: 0, populationAvant: pop, populationApres: pop, fleaux: [], famine: null, nature: null, malade: i >= 0 && state.catastrophes.maladeJusqua[i] !== null };
  };
  if (villes.length === 0) return { instantane: p.instantane, changements: p.siteIds.map(rien), events: [] };

  state.rattrapage ??= { faitJusqua: new Array<number>(n).fill(0), frappes: [] };
  const r = state.rattrapage;
  const world = mondeDeLaPartieDe(p.world, p.graineDePartie);
  const monde = indexerMonde(world);
  poserLesTerres(state, monde);
  const events: SimEvent[] = [];
  const emit = (event: HistoryEvent, cause?: Cause) => events.push({ ...event, importance: importanceOf(event), ...(cause?.kind === "personnage" || cause?.kind === "vie_du_monde" ? { cause } : {}) });

  // V4-220 : ce que la partie a changé dans chaque ville, avant de vivre ses saisons.
  const effets = new Map(villes.map((v) => [v.i, appliquerLesFaits(state, year, p.faits ?? [], monde, emit, v.i)]));

  // Le climat de l'année, tiré d'avance (§12.7) : le pas annuel le trouvera fait.
  stepClimat(state, year, rngOf(world.seed, "climat", year), monde, emit);
  const regions = tiragesDeRegion(state, rngOf(world.seed, "catastrophes", year), monde);
  const graineCatastrophes = graineDeLAnnee(world.seed, "catastrophes", year);
  const graineRecoltes = graineDeLAnnee(world.seed, "recoltes", year);
  const travail = travailRecoltes(monde);

  const vecu = new Map<number, { fleaux: ChangementsDuRattrapage["fleaux"]; famine: ChangementsDuRattrapage["famine"] }>(villes.map((v) => [v.i, { fleaux: [], famine: null }]));
  const premier = Math.min(...villes.map((v) => v.depuis));
  for (let s = premier; s < cible; s++) {
    const saison = s - year * 4;
    for (const { i, depuis } of villes) {
      if (s < depuis) continue;
      const sien = vecu.get(i)!;
      const effet = effets.get(i)!;
      const coups = catastrophesDeLaSaison(state, year, saison, i, graineCatastrophes, regions, monde, emit);
      for (const [genre, part] of coups.fleaux) sien.fleaux.push({ annee: year, saison: SAISONS[saison]!, genre, part: Math.round(part * 1000) / 1000 });
      const avaitFaim = state.recoltes.famineDebut[i] !== null;
      const commence = recolteDeLaSaison(state, year, saison, i, graineRecoltes, monde, travail);
      if (saison === 2) sien.famine = commence ? "commence" : avaitFaim && state.recoltes.famineDebut[i] !== null ? "dure" : null;
      relierLesGreniers(state, effet.greniers, monde);
      natureDeLaSaison(state, monde, i, saison);
      let morts = coups.morts;
      if (s === depuis) morts = 1 - (1 - morts) * (1 - (effet.desastres.get(i) ?? 0));
      const porte = s === depuis ? effet.fleaux.get(i) : undefined;
      if (porte && state.catastrophes.maladeJusqua[i] === null) {
        const part = porterUnFleau(state, year, graineCatastrophes, i, porte);
        morts = 1 - (1 - morts) * (1 - part);
        sien.fleaux.push({ annee: year, saison: SAISONS[saison]!, genre: "epidemic", part: Math.round(part * 1000) / 1000 });
      }
      vivreUneSaison(state, year, i, monde, morts);
    }
  }
  for (const { i } of villes) r.faitJusqua[i] = cible;

  const parVille = new Map(villes.map((v) => [v.i, v]));
  return {
    instantane: versInstantane(state),
    changements: p.siteIds.map((siteId) => {
      const i = state.sites.findIndex((s) => s.id === siteId);
      const v = parVille.get(i);
      if (!v) return rien(siteId);
      const sien = vecu.get(i)!;
      return {
        siteId,
        saisons: cible - v.depuis,
        populationAvant: v.avant,
        populationApres: state.population.pop[i]!,
        fleaux: sien.fleaux,
        famine: sien.famine,
        nature: state.nature ? natureAuRang(state.nature, i) : null,
        malade: state.catastrophes.maladeJusqua[i] !== null,
      };
    }),
    events,
  };
}
