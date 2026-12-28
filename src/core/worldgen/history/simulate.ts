import type { AbstractWorld } from "../world";
import { simulateLineages, type Lineages } from "./lineages";
import { figureEnResume, figuresOf, mondeDesFigures, type Figure } from "./figures";
import { legendeEnResume, legendesOf, type Legende } from "./legendes";
import { artefactEnResume, artefactsOf, type Artefact } from "./artefacts";
import { toHistoryEvent } from "./sim/journal";
import { mondeDuTamis, notesDeCause, PLAFOND_PAR_DEFAUT, sift } from "./sim/tamis";
import type { GenreDeFait, RangDeNotable } from "./sim/faits";
import { aLaFin, runSimulationParSiecles, type AvancementDuCalcul } from "./sim/pas";
import { richessesDuPresent } from "./sim/economie";
import { resumeDeLHistoire } from "./sim/resume";
import type { GenreDeBande } from "../bandes";
import { versInstantane, type SimSnapshot } from "./sim/instantane";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { SettlementWealth } from "../../schemas/blocks/settlement";

/**
 * Le simulateur d'histoire, couche 1 (specs/generation-du-monde.md §9,
 * ADR 0104 §7) : trois sortes d'événements, des fondations, des guerres et
 * des fins de règne, sur des siècles, au niveau des États et des villes,
 * jamais des individus.
 *
 * **Le présent est fixé.** La chronique aboutit au monde tel qu'il est :
 * chaque État existe à la fin, sa capitale est fondée avant ses autres
 * villes, les guerres imposées sont gardées telles quelles. Depuis
 * V3.2-191, les guerres inventées se jouent et leur paix cède des villes ;
 * la convergence vers la carte (V3.2-192) fera aboutir ces frontières au
 * présent.
 *
 * Pur et déterministe : même monde, même durée, même chronique. Depuis
 * V3.2-186 (ADR 0137), les années passent une à une dans le pas annuel
 * (`sim/pas.ts`), avec une graine par couche et par année ; cette fonction
 * passe le journal au tamis (V3.2-193) et appelle les couches 2 et 3.
 */

/** V3.2-188 — une catastrophe d'une année dans une région ; un membre par genre, pour que TypeScript les distingue. */
type RegionDisaster<K extends string> = { kind: K; year: number; regionId: string; siteIds: string[]; deathShare: number };

export type HistoryEvent =
  | { kind: "founding"; year: number; siteId: string; stateId: string | null; isStateFounding: boolean }
  | {
      kind: "war";
      year: number;
      /** `null` : toujours en cours au présent. */
      endYear: number | null;
      attackers: string[];
      defenders: string[];
      /** Le nom imposé ; `null` pour une guerre inventée, nommée par ses camps à l'affichage. */
      name: string | null;
      imposed: boolean;
    }
  | { kind: "ruler_death"; year: number; stateId: string; rulerOrdinal: number }
  /** V3.2-187 — un volcan de la carte entre en éruption ; `siteIds` : les villes fondées qui en souffrent, la plus proche d'abord. */
  | { kind: "eruption"; year: number; volcanoId: string; name: string; siteIds: string[] }
  /** V3.2-187 — une sécheresse frappe une région (une province) ; `endYear` `null` : elle dure encore au présent. */
  | { kind: "drought"; year: number; endYear: number | null; regionId: string; siteIds: string[] }
  /** V3.2-187 — un âge froid ou doux d'au moins trente ans ; `endYear` `null` : il dure encore au présent. */
  | { kind: "climate_era"; year: number; endYear: number | null; tone: "froid" | "doux" }
  /** V3.2-187 — une famine dans une région ; `severity` de 0 à 1, le pire manque d'une de ses villes ; `endYear` `null` : elle dure encore. */
  | { kind: "famine"; year: number; endYear: number | null; regionId: string; siteIds: string[]; severity: number }
  /**
   * V3.2-188 — les catastrophes d'une année dans une région (crue, séisme,
   * sauterelles, tempête), ou d'une ville (incendie) ; `deathShare` : la pire
   * part de morts d'une de ses villes (0 à 1).
   */
  | RegionDisaster<"flood">
  | RegionDisaster<"earthquake">
  | RegionDisaster<"locusts">
  | RegionDisaster<"storm">
  | { kind: "fire"; year: number; siteId: string; deathShare: number; wealthLoss: number }
  /**
   * V3.2-188 — une épidémie, écrite à sa fin ; `siteIds` : les vingt plus
   * grandes villes touchées, `siteCount` : toutes ; `deaths` : les morts
   * (personnes) ; `endYear` `null` : elle court encore au présent.
   */
  | { kind: "epidemic"; year: number; endYear: number | null; originSiteId: string; siteIds: string[]; siteCount: number; deaths: number }
  /** V3.2-189 — une ville de la carte désertée puis refondée. */
  | { kind: "refounding"; year: number; siteId: string; stateId: string | null }
  /** V3.2-189 — une ville désertée (moins de cent âmes) : sa raison (`reason`), l'État qui la tenait, sa fondation. */
  | { kind: "ruin"; year: number; siteId: string; stateId: string | null; reason: string; foundedYear: number | null }
  /** V3.2-189 — un exode : des gens quittent une région pour une même cause, l'année dite ; `people` : combien. */
  | { kind: "exodus"; year: number; regionId: string; reason: string; people: number; toSiteIds: string[] }
  /** V3.2-190 — un âge d'or ou une crise d'un État, écrit à sa fin ; `endYear` `null` : il dure encore au présent. */
  | { kind: "economic_era"; year: number; endYear: number | null; stateId: string; tone: "age_d_or" | "crise" }
  /** V3.2-191 — un État naît en cours d'histoire dans une ville qui existait déjà (`fromStateId` : l'État qui la tenait, ou personne). */
  | { kind: "state_birth"; year: number; stateId: string; capitalSiteId: string; fromStateId: string | null }
  /**
   * V3.2-191 — la paix d'une guerre commencée en `warYear` : le camp vainqueur
   * (`null` : paix blanche), les villes cédées au vainqueur, le tribut, la
   * vassalité du vaincu. Les lignées y lisent qui a perdu.
   */
  | {
      kind: "war_end";
      year: number;
      warYear: number;
      attackers: string[];
      defenders: string[];
      winner: "attackers" | "defenders" | null;
      siteIds: string[];
      tribute: boolean;
      vassal: boolean;
    }
  /** V3.2-191 — une ville prise au siège (l'année du siège), gardée à la paix. */
  | { kind: "town_taken"; year: number; siteId: string; fromStateId: string; toStateId: string }
  /** V3.2-191 — un État qui a perdu sa capitale s'installe dans sa plus grande ville. */
  | { kind: "capital_moved"; year: number; stateId: string; fromSiteId: string; toSiteId: string }
  /** V3.2-191 — un État disparaît (`reason` : `conquete`, `effondrement`, `annexion`, `reglement`). */
  | { kind: "state_fall"; year: number; stateId: string; reason: string }
  /**
   * V3.2-192 — le règlement final : une cession de villes entre deux États
   * (`motive` : `paix`, `mariage`, `arbitrage`, `rachat`, `heritage`,
   * `partage` à la chute d'un État hors carte, ou `vassalite` quand le traité
   * ne fait que finir une vassalité).
   */
  | { kind: "treaty"; year: number; fromStateId: string; toStateId: string; siteIds: string[]; motive: string }
  /** V3.2-192 — dans la fenêtre de convergence, des villes se soulèvent contre leur maître pour rejoindre l'État que la carte leur donne. */
  | { kind: "uprising"; year: number; fromStateId: string; toStateId: string; siteIds: string[] }
  /** V3.2-192 — une ville libre se donne à un État. */
  | { kind: "rallying"; year: number; siteId: string; toStateId: string }
  /** V3.2-192 — une ville quitte son État et devient libre. */
  | { kind: "independence"; year: number; siteId: string; fromStateId: string }
  /** V3.2-199 — la religion d'un État (celle de sa capitale) change. */
  | { kind: "state_religion"; year: number; stateId: string; religionId: string; religionName: string; fromReligionId: string; fromReligionName: string }
  /** V3.2-199 — un schisme : une branche (« Rite de … ») naît de sa religion mère et prend les villes d'un État (les vingt premières dans `siteIds`). */
  | { kind: "schism"; year: number; religionId: string; name: string; parentId: string; parentName: string; stateId: string; siteIds: string[] }
  /**
   * V4-220 (spec §13.8) — un fait de la partie que l'histoire a pris en compte
   * (`sim/faits.ts`). Jamais dans une histoire d'avant le présent.
   */
  | { kind: "played_fact"; year: number; factId: string; fact: GenreDeFait; siteId: string | null; stateId: string | null; force: number; rank: RangDeNotable | null; title: string | null }
  /** V4-214 — un chemin gagne un genre entre deux villes : un sentier devient une route (`road`), ou un chemin effacé se retrace (`trail`). `stateIds` : les maîtres de ses bouts. */
  | { kind: "road_built"; year: number; siteIds: [string, string]; stateIds: string[]; to: "road" | "trail" }
  /** V4-214 — un chemin perd un genre : une route redevient un sentier (`trail`), ou le sentier s'efface (`erased`). */
  | { kind: "road_lost"; year: number; siteIds: [string, string]; stateIds: string[]; to: "trail" | "erased" }
  /** V4-215 — une ville marchande prend sa foire annuelle ; `stateId` : son maître. */
  | { kind: "fair_founded"; year: number; siteId: string; stateId: string | null }
  /** V4-215 — une foire née en `since` ne se tient plus. */
  | { kind: "fair_lost"; year: number; siteId: string; stateId: string | null; since: number }
  /**
   * V4-216 — une bande ou une compagnie, écrite une fois, à sa fin, et datée de
   * sa naissance ; `endYear` et `end` `null` : elle tient encore la route au
   * présent. `size` : son plus grand effectif ; `linkedSiteIds` : les villes au
   * bout des liens qu'elle tenait depuis `siteId` ; `stateId` : son maître alors.
   */
  | {
      kind: "band";
      year: number;
      endYear: number | null;
      bandId: string;
      band: GenreDeBande;
      siteId: string;
      stateId: string | null;
      linkedSiteIds: string[];
      size: number;
      end: "dispersee" | "detruite" | "seigneur" | "engagee" | "personnage" | null;
    };

export interface Chronicle {
  startYear: number;
  presentYear: number;
  events: HistoryEvent[];
  /** Événements écartés par le tamis. */
  dropped: number;
  /**
   * V3.2-193 — pour un événement gardé dont la cause directe a été écartée,
   * cette cause en quelques mots (« après trois ans de sécheresse ») ; clé :
   * l'identifiant de l'événement (`idOf`).
   */
  notes?: Record<string, string>;
  /** V3.2-146 — couches 2 et 3 : les maisons, les souverains nommés, les usurpations et les exils. */
  lineages: Lineages;
  /** V3.2-200 — les figures de l'histoire (généraux, chefs, fondateurs, héros, guides), tirées après coup du journal gardé. */
  figures?: Figure[];
  /** V3.2-199 — les légendes : les grands faits anciens, déformés (sans prose). */
  legends?: Legende[];
  /** V3.2-199 — les artefacts nés des faits (épées, reliques, couronnes), avec leur dernier lieu connu. */
  artefacts?: Artefact[];
  /** V3.2-187 — le climat du présent, pour la météo (V3.2-195) : l'écart de la dernière année et son évolution sur un siècle, en °C. */
  climate: { globalAnomalyC: number; centuryTrendC: number };
  /** V3.2-193 — le résumé compact de l'histoire (spec §7.2), gardé dans le bloc `generated_world`. */
  summary?: HistorySummary;
  /** V3.2-196 — l'instantané de l'état au présent, si demandé (`HistoryOptions.instantane`). */
  instantane?: SimSnapshot;
  /** V3.2-190 — la richesse du présent de chaque ville de la carte, telle que l'histoire l'a faite (bloc `settlement`, `wealth`). */
  wealth: Record<string, SettlementWealth>;
  /**
   * V3.2-191 — les États absents de la carte (du passé, ou nés d'une
   * sécession), pour nommer ce qui les cite. Un royaume disparu garde sa
   * cause (`endCause`), ses capitales successives et ses villes à son sommet.
   */
  pastStates: Array<{
    id: string;
    name: string;
    cultureId: string | null;
    capitalSiteId: string;
    foundedYear: number | null;
    endYear: number | null;
    endCause: string | null;
    capitals: Array<{ year: number; siteId: string }>;
    peakYear: number | null;
    peakSiteIds: string[];
  }>;
}

export interface HistoryOptions {
  /** Durée simulée, de 10 à 2 000 ans. */
  years: number;
  /** V3.2-193 — le plafond du tamis (1 500 par défaut) : chaque partie copie sa frise (docs/QUOTAS.md, ADR 0126). */
  plafond?: number;
  /** V3.2-196 — rendre aussi l'instantané de l'état au présent (`Chronicle.instantane`), pour que l'histoire continue après. */
  instantane?: boolean;
}

const KIND_ORDER: Record<HistoryEvent["kind"], number> = {
  climate_era: 0,
  eruption: 1,
  earthquake: 2,
  flood: 3,
  storm: 4,
  fire: 5,
  locusts: 6,
  drought: 7,
  famine: 8,
  epidemic: 9,
  founding: 10,
  refounding: 11,
  exodus: 12,
  ruin: 13,
  war: 14,
  town_taken: 15,
  war_end: 16,
  capital_moved: 17,
  state_fall: 18,
  state_birth: 19,
  treaty: 20,
  rallying: 21,
  independence: 22,
  uprising: 23,
  economic_era: 24,
  ruler_death: 25,
  state_religion: 26,
  schism: 27,
  played_fact: 28,
  road_built: 29,
  road_lost: 30,
  fair_founded: 31,
  fair_lost: 32,
  band: 33,
};

function presentClimate(series: readonly number[]): Chronicle["climate"] {
  const round = (n: number) => Math.round(n * 100) / 100;
  const last = series[series.length - 1] ?? 0;
  const before = series[Math.max(0, series.length - 101)] ?? last;
  return { globalAnomalyC: round(last), centuryTrendC: round(last - before) };
}

export function simulateHistory(world: AbstractWorld, options: HistoryOptions): Chronicle {
  return aLaFin(simulateHistoryParSiecles(world, options));
}

/** V3.2-197 — la même histoire, rendue siècle par siècle (Web Worker, ou fil principal par tranches). */
export function* simulateHistoryParSiecles(world: AbstractWorld, options: HistoryOptions): Generator<AvancementDuCalcul, Chronicle> {
  const sim = yield* runSimulationParSiecles(world, { years: options.years, instantane: options.instantane === true });
  const presentYear = world.presentYear;

  const climate = presentClimate(sim.state.climat.series);
  // Le tamis (V3.2-193), puis l'ordre chronologique.
  const gardes = sift(sim.journal, mondeDuTamis(world, sim.startYear), options.plafond ?? PLAFOND_PAR_DEFAUT);
  const kept = gardes
    .map((index) => ({ event: sim.journal[index], index }))
    .sort((x, y) => x.event.year - y.event.year || KIND_ORDER[x.event.kind] - KIND_ORDER[y.event.kind] || x.index - y.index)
    .map((x) => toHistoryEvent(x.event));
  const lineages = simulateLineages(world, { presentYear, events: kept });
  // V3.2-200 — les figures, après coup, sur tout le journal (une figure vivante naît souvent d'un événement récent que le tamis écarte) ;
  // au plus une pour dix entrées de frise, et la frise nomme celles dont l'événement est gardé.
  const figures = figuresOf(
    sim.journal,
    mondeDesFigures(world, sim.state.states, lineages),
    kept.length,
  );
  // V3.2-199 — les légendes, après coup : la religion de chaque ville et de chaque État au présent.
  const religionDeVille = new Map(world.sites.flatMap((s) => (s.religionId ? [[s.id, s.religionId] as const] : [])));
  const legends = legendesOf(sim.journal, {
    seed: world.seed,
    presentYear,
    religionDeVille,
    religionDEtat: new Map(world.states.flatMap((s) => (religionDeVille.has(s.capitalSiteId) ? [[s.id, religionDeVille.get(s.capitalSiteId)!] as const] : []))),
    figures,
  });

  const pastStates = sim.state.states
    .filter((s) => s.passe)
    .map((s) => ({
      id: s.id,
      name: s.name,
      cultureId: s.cultureId,
      capitalSiteId: s.capitales[0]?.[1] ?? s.capitalSiteId,
      foundedYear: s.naissance,
      endYear: s.mort,
      endCause: s.causeDeMort,
      capitals: s.capitales.map(([year, siteId]) => ({ year, siteId })),
      peakYear: s.etendueMaxAnnee,
      peakSiteIds: [...s.etendueMaxVilles],
    }));
  const artefacts = artefactsOf(figures, pastStates);
  return {
    startYear: sim.startYear,
    presentYear,
    events: kept,
    dropped: sim.journal.length - kept.length,
    notes: notesDeCause(sim.journal, gardes, presentYear),
    lineages,
    figures,
    legends,
    climate,
    summary: { ...resumeDeLHistoire(sim, world, climate), figures: figures.map(figureEnResume), legends: legends.map(legendeEnResume), artefacts: artefacts.map(artefactEnResume) },
    wealth: richessesDuPresent(sim.state, sim.monde),
    pastStates,
    artefacts,
    ...(sim.instantane ? { instantane: versInstantane(sim.instantane) } : {}),
  };
}
