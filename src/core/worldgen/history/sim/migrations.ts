import { etatsEnGuerre, type WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";
import { facteurDAttrait } from "./foires";
import { accueillirMoeurs, appliquerArriveesMoeurs, facteurDAccueil, type TravailMoeurs } from "./moeurs";
import { accueillirReligion, partirReligion, appliquerArriveesReligion, type TravailReligions } from "./religions";
import { effetDe } from "./reponses";
import { scandaleEntreVilles } from "./scandales";

/**
 * V3.2-189 (spec §5.4) — Les migrations, dans la couche population. La
 * famine, la guerre, la maladie et le surpeuplement poussent au départ ; les
 * partants vont vers les villes reliées, d'autant plus volontiers qu'elles
 * sont proches, ont de la place et sont en paix ; ils emportent leurs
 * peuples. Deux passes (tous les départs, puis toutes les arrivées) : l'ordre
 * des villes ne compte pas. Une lente assimilation fait pencher chaque ville
 * vers son peuple majoritaire sans effacer ses minorités.
 */

/** Les causes de départ, dans l'ordre des termes de la formule. */
export const CAUSES_DE_DEPART = [
  "famine",
  "guerre",
  "epidemie",
  "oppression",
  "surpeuplement",
] as const;
export type CauseDeDepart = (typeof CAUSES_DE_DEPART)[number];

/** Au plus un cinquième de la ville part dans l'année. */
const DEPART_MAX = 0.2;
/** Un flux plus gros (personnes, ou part de la ville d'arrivée) est un exode, écrit au journal. */
const EXODE_PERSONNES = 1_000;
const EXODE_PART = 0.1;
/** Chaque minorité glisse de 0,2 % par an vers le peuple majoritaire. */
const ASSIMILATION = 0.002;
/**
 * Les échanges ordinaires (mariages, apprentis, marchands qui s'établissent) :
 * chaque année, 0,2 % de chaque ville s'installe dans une ville reliée.
 * Ajout aux lignes directrices : sans eux, les peuples ne se mêlent qu'au gré
 * des famines, que l'assimilation efface (1 % de villes mêlées sur Anteau).
 */
const ECHANGE = 0.002;
/**
 * Les échanges et l'assimilation, lents, se font tous les cinq ans, à taux
 * quintuplé (spec §12.7) : mêler les parts de peuples chaque année pour
 * chaque ville coûtait à lui seul plus que le budget de la couche.
 */
const PAS_LENT = 5;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/**
 * La part qui part dans l'année, et sa cause (le terme le plus lourd), pure.
 * `famine` : la force du manque (0 à 1) ; `stabilite` : celle de l'État (1 tant
 * que V3.2-191 ne la tient pas, donc sans oppression) ; `pression` : pop / capacité.
 */
export function departDe(
  famine: number,
  guerre: boolean,
  malade: boolean,
  stabilite: number,
  pression: number,
  out: { part: number; cause: CauseDeDepart | null } = { part: 0, cause: null },
): { part: number; cause: CauseDeDepart | null } {
  // Sans tableau ni objet neuf : appelé pour chaque ville chaque année (spec §12.2).
  const t0 = 0.1 * famine;
  const t1 = guerre ? 0.03 : 0;
  const t2 = malade ? 0.02 : 0;
  const t3 = 0.01 * (1 - stabilite);
  const t4 = 0.05 * Math.max(0, pression - 1);
  const total = t0 + t1 + t2 + t3 + t4;
  let pire = 0;
  let max = t0;
  if (t1 > max) {
    max = t1;
    pire = 1;
  }
  if (t2 > max) {
    max = t2;
    pire = 2;
  }
  if (t3 > max) {
    max = t3;
    pire = 3;
  }
  if (t4 > max) pire = 4;
  out.part = Math.min(DEPART_MAX, total);
  out.cause = total > 0 ? CAUSES_DE_DEPART[pire] : null;
  return out;
}

/** L'attrait d'une ville d'arrivée : de la place, la paix, la proximité. */
export function attraitDe(
  pop: number,
  capacite: number,
  enDifficulte: boolean,
  km: number,
): number {
  return (
    (Math.min(1, Math.max(0.05, 1 - pop / capacite)) *
      (enDifficulte ? 0.3 : 1)) /
    (1 + km / 50)
  );
}

export interface TravailMigrations {
  enGuerre: Set<string>;
  arrivees: Float64Array;
  /** V4-214 — les gens passés cette année par chaque demi-lien (`monde.debutLiens`), pour le trafic des routes. */
  passages: Float64Array;
  partsArrivees: Float64Array;
  /** V4-32 — les lignées arrivées, comme les parts. */
  ligneesArrivees: Float64Array;
  /** Par région de départ et par cause : les personnes parties en exode, et leurs villes d'arrivée. */
  exode: Float64Array;
  exodeVers: number[][];
  depart: { part: number; cause: CauseDeDepart | null };
  /** Un exode au moins cette année. */
  exodes: boolean;
  /** Par ville, cette année : 1 si elle est en guerre, malade ou en famine. */
  difficile: Uint8Array;
  /** V4-35, V4-36 : l'accueil de chaque ville cette année, d'après ses mœurs et ses usages. */
  accueil: Float64Array;
  /** L'attrait de chaque voisine de la ville en cours (brouillon). */
  poids: Float64Array;
  /** V3.2-199 — les religions arrivées avec les migrants (absentes sans religions). */
  religions?: TravailReligions;
  /** V4-35 — les mœurs arrivées avec les migrants. */
  moeurs?: TravailMoeurs;
}

export function travailMigrations(
  monde: MondeSim,
  nbParts: number,
  religions?: TravailReligions,
  moeurs?: TravailMoeurs,
): TravailMigrations {
  const n = monde.siteIds.length;
  const cles = monde.regionIds.length * CAUSES_DE_DEPART.length;
  return {
    enGuerre: new Set(),
    arrivees: new Float64Array(n),
    passages: new Float64Array(monde.debutLiens[n]),
    partsArrivees: new Float64Array(n * nbParts),
    ligneesArrivees: new Float64Array(n * nbParts),
    exode: new Float64Array(cles),
    exodeVers: Array.from({ length: cles }, () => []),
    depart: { part: 0, cause: null },
    exodes: false,
    difficile: new Uint8Array(n),
    accueil: new Float64Array(n),
    poids: new Float64Array(Math.max(1, ...monde.voisins.map((v) => v.length))),
    ...(religions ? { religions } : {}),
    ...(moeurs ? { moeurs } : {}),
  };
}

function enDifficulte(
  state: WorldSimState,
  j: number,
  enGuerre: ReadonlySet<string>,
): boolean {
  const stateId = state.sites[j].stateId;
  return (
    (stateId !== null && enGuerre.has(stateId)) ||
    state.catastrophes.maladeJusqua[j] !== null ||
    state.recoltes.famineDebut[j] !== null
  );
}

/** V4-270 (§1.5) — à distance égale, qui fuit (la famine, la guerre, l'épidémie, le surpeuplement) choisit la ville qui le scandalise le moins : chaque scandale ôte tant d'attrait. Les échanges ordinaires et le surpeuplement ne le regardent pas : on va alors au plus proche. */
const fuitUnFleau = (cause: CauseDeDepart | null): boolean => cause !== null && cause !== "surpeuplement";
export const SCANDALE_DU_MIGRANT = 0.1;
const facteurDuScandale = (state: WorldSimState, monde: MondeSim, i: number, j: number, year: number): number => 1 / (1 + SCANDALE_DU_MIGRANT * scandaleEntreVilles(state, monde, i, j, year));

export function migrer(
  state: WorldSimState,
  year: number,
  monde: MondeSim,
  travail: TravailMigrations,
  emit: Emit,
): void {
  const p = state.population;
  const K = p.nbParts;
  const n = monde.siteIds.length;
  const lignees = p.lignees;
  const { arrivees, partsArrivees, ligneesArrivees, depart, difficile, accueil, poids, passages } = travail;
  passages.fill(0);
  etatsEnGuerre(state, year, travail.enGuerre);
  for (let j = 0; j < n; j++) {
    difficile[j] =
      state.sites[j].founded && enDifficulte(state, j, travail.enGuerre) ? 1 : 0;
    accueil[j] = facteurDAccueil(state, j) * effetDe(state, j, "accueil") * facteurDAttrait(state, j);
  }
  const lente = (year - state.startYear) % PAS_LENT === 0;
  const echange = lente ? ECHANGE * PAS_LENT : 0;

  // 1. Les départs, et leur répartition entre les voisines (sur les populations d'avant les arrivées).
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    // Le cas courant, sans calcul : ni échange cette année, ni fléau, ni surpeuplement.
    // (V3.2-191 : la stabilité de l'État devra entrer ici quand elle fera partir des gens.)
    if (echange === 0 && difficile[i] === 0 && p.pop[i] <= monde.capacite[i])
      continue;
    const stateId = state.sites[i].stateId;
    const famine =
      state.recoltes.famineDebut[i] !== null ? state.recoltes.manque[i] : 0;
    const { part, cause } = departDe(
      famine,
      stateId !== null && travail.enGuerre.has(stateId),
      state.catastrophes.maladeJusqua[i] !== null,
      1,
      p.pop[i] / monde.capacite[i],
      depart,
    );
    const fuite = cause === null ? 0 : part * p.pop[i];
    const flux = fuite + echange * p.pop[i];
    if (flux <= 0) continue;
    if (cause !== null) p.dernierFleau[i] = cause;
    const voisins = monde.voisins[i];
    const km = monde.voisinsKm[i];
    let total = 0;
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      poids[v] = state.sites[j].founded
        ? attraitDe(p.pop[j], monde.capacite[j], difficile[j] === 1, km[v]) * accueil[j] * (fuitUnFleau(cause) ? facteurDuScandale(state, monde, i, j, year) : 1)
        : 0;
      total += poids[v];
    }
    // Sans voisine où aller, personne n'échange ; des fuyards, la moitié reste, l'autre disparaît (morts en chemin, dispersés).
    if (total <= 0) {
      p.pop[i] -= fuite / 2;
      continue;
    }
    p.pop[i] -= flux;
    partirReligion(state, travail.religions, i);
    const cle =
      cause === null
        ? -1
        : monde.region[i] * CAUSES_DE_DEPART.length +
          CAUSES_DE_DEPART.indexOf(cause);
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      if (poids[v] <= 0) continue;
      const venus = (flux * poids[v]) / total;
      arrivees[j] += venus;
      passages[monde.debutLiens[i] + v] = venus;
      for (let k = 0; k < K; k++)
        partsArrivees[j * K + k] += p.parts[i * K + k] * venus;
      if (lignees !== undefined) for (let k = 0; k < K; k++) ligneesArrivees[j * K + k] += lignees[i * K + k] * venus;
      accueillirReligion(state, travail.religions, j, venus);
      accueillirMoeurs(state, travail.moeurs, j, i, venus);
      const fuyards = (fuite * poids[v]) / total;
      if (
        cle >= 0 &&
        (fuyards > EXODE_PERSONNES || fuyards > EXODE_PART * p.pop[j])
      ) {
        travail.exode[cle] += fuyards;
        travail.exodes = true;
        if (!travail.exodeVers[cle].includes(j)) travail.exodeVers[cle].push(j);
      }
    }
  }

  // 2. Les arrivées : les parts de peuples suivent.
  for (let j = 0; j < n; j++) {
    const venus = arrivees[j];
    if (venus <= 0) continue;
    const total = p.pop[j] + venus;
    for (let k = 0; k < K; k++) {
      p.parts[j * K + k] =
        (p.parts[j * K + k] * p.pop[j] + partsArrivees[j * K + k]) / total;
      partsArrivees[j * K + k] = 0;
    }
    for (let k = 0; lignees !== undefined && k < K; k++) {
      lignees[j * K + k] = (lignees[j * K + k] * p.pop[j] + ligneesArrivees[j * K + k]) / total;
      ligneesArrivees[j * K + k] = 0;
    }
    appliquerArriveesReligion(state, travail.religions, j, p.pop[j], venus);
    appliquerArriveesMoeurs(state, travail.moeurs, j, p.pop[j], venus);
    p.pop[j] = total;
    arrivees[j] = 0;
  }

  // 3. L'assimilation lente vers le peuple majoritaire (jamais les lignées : on change de peuple, pas de visage).
  for (let i = 0; lente && i < n; i++) {
    if (!state.sites[i].founded) continue;
    let majorite = 0;
    for (let k = 1; k < K; k++)
      if (p.parts[i * K + k] > p.parts[i * K + majorite]) majorite = k;
    for (let k = 0; k < K; k++) {
      if (k === majorite) continue;
      const glisse = ASSIMILATION * PAS_LENT * p.parts[i * K + k];
      if (glisse === 0) continue;
      p.parts[i * K + k] -= glisse;
      p.parts[i * K + majorite] += glisse;
    }
  }

  // 4. Les exodes de l'année, par région de départ et par cause.
  if (!travail.exodes) return;
  travail.exodes = false;
  for (let cle = 0; cle < travail.exode.length; cle++) {
    if (travail.exode[cle] <= 0) continue;
    const r = Math.floor(cle / CAUSES_DE_DEPART.length);
    const cause = CAUSES_DE_DEPART[cle % CAUSES_DE_DEPART.length];
    emit({
      kind: "exodus",
      year,
      regionId: monde.regionIds[r],
      reason: cause,
      people: Math.round(travail.exode[cle]),
      toSiteIds: travail.exodeVers[cle].map((j) => monde.siteIds[j]).sort(),
    });
    travail.exode[cle] = 0;
    travail.exodeVers[cle] = [];
  }
}

/** V4-215 — ce qu'une voisine a d'attirant, vue de la ville `i` : les poids de `migrer`, pour un seul lien. 0 si elles ne sont pas voisines. */
export function attraitDuLien(state: WorldSimState, monde: MondeSim, i: number, j: number, enGuerre: ReadonlySet<string>, year?: number): number {
  const v = monde.voisins[i].indexOf(j);
  if (v < 0 || !state.sites[j].founded) return 0;
  return attraitDe(state.population.pop[j], monde.capacite[j], enDifficulte(state, j, enGuerre), monde.voisinsKm[i][v]) * facteurDAccueil(state, j) * facteurDAttrait(state, j) * (year === undefined ? 1 : facteurDuScandale(state, monde, i, j, year));
}

/**
 * V4-214 — les gens qui passent en un an d'une ville à une voisine (le demi-lien
 * `v` de la ville `i`), relus de l'état : les départs et les échanges ordinaires
 * de `migrer`, répartis de la même façon, sans rien déplacer.
 */
export function passagesDuDemiLien(state: WorldSimState, year: number, monde: MondeSim, i: number, v: number): number {
  if (!state.sites[i].founded || !state.sites[monde.voisins[i][v]].founded) return 0;
  const p = state.population;
  const enGuerre = new Set<string>();
  etatsEnGuerre(state, year, enGuerre);
  const stateId = state.sites[i].stateId;
  const { part, cause } = departDe(
    state.recoltes.famineDebut[i] !== null ? state.recoltes.manque[i] : 0,
    stateId !== null && enGuerre.has(stateId),
    state.catastrophes.maladeJusqua[i] !== null,
    1,
    p.pop[i] / monde.capacite[i],
  );
  const poidsDe = (w: number): number => {
    const j = monde.voisins[i][w];
    if (!state.sites[j].founded) return 0;
    return attraitDe(p.pop[j], monde.capacite[j], enDifficulte(state, j, enGuerre), monde.voisinsKm[i][w]) * facteurDAccueil(state, j) * effetDe(state, j, "accueil") * facteurDAttrait(state, j) * (fuitUnFleau(cause) ? facteurDuScandale(state, monde, i, j, year) : 1);
  };
  let total = 0;
  for (let w = 0; w < monde.voisins[i].length; w++) total += poidsDe(w);
  if (total <= 0) return 0;
  return ((part + ECHANGE) * p.pop[i] * poidsDe(v)) / total;
}
