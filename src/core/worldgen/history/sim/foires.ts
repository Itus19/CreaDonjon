import type { TravailEconomie } from "./economie";
import type { RoutesSim, WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { TravailMigrations } from "./migrations";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";

/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Les foires : une ville riche et
 * bien reliée depuis vingt ans prend la sienne, et la perd quand ce n'est plus
 * vrai depuis vingt ans. C'est le seul passage que l'histoire garde ; le
 * calendrier (`passages.ts`) se recalcule.
 *
 * `REVENU_DE_FOIRE` et `facteurDAttrait` sont lus par les couches économie et
 * population dans l'état de l'année d'avant : aucune couche n'en appelle une autre.
 */

/**
 * Une ville riche l'est par rapport aux autres : la richesse monte partout au
 * fil des siècles (1,65 de médiane au présent d'Anteau), et un seuil fixe à 1,2
 * donnait une foire à quatre villes sur dix.
 */
export const RICHESSE_DE_FOIRE = 1.2;
/** Le cran « fréquenté » (`crans.ts`). */
const TRAFIC_DE_FOIRE = 2_200;
const LIENS_DE_FOIRE = 2;
export const ANNEES_DE_FOIRE = 20;
/** Chaque ville est regardée tous les cinq ans, chacune son année : une foire ne se joue pas à un an près (spec §12.2). */
const PAS_DE_FOIRE = 5;
/** Ce que la foire rapporte à sa ville : 2 % de revenu (`economie.ts`). */
export const REVENU_DE_FOIRE = 1.02;
const ATTRAIT_DE_FOIRE = 1.1;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export const aSaFoire = (state: Pick<WorldSimState, "routes">, i: number): boolean => (state.routes?.foireDepuis?.[i] ?? null) !== null;

/** Ce que la foire attire de monde : 10 % d'attrait. */
export const facteurDAttrait = (state: Pick<WorldSimState, "routes">, i: number): number => (aSaFoire(state, i) ? ATTRAIT_DE_FOIRE : 1);

/**
 * Au départ, aucune foire. Un monde déjà au présent (instantané écrit avant ce
 * ticket) n'attend pas vingt ans de jeu : ses villes riches sont à cinq ans de la leur.
 */
export function foiresInitiales(state: WorldSimState): Required<Pick<RoutesSim, "foireDepuis" | "foireSerie">> {
  const auPresent = state.year >= state.presentYear;
  const seuil = RICHESSE_DE_FOIRE * richesseMoyenne(state);
  return {
    foireDepuis: state.sites.map(() => null),
    foireSerie: state.sites.map((_, i) => (auPresent && state.economie.richesse[i] > seuil ? ANNEES_DE_FOIRE - PAS_DE_FOIRE : 0)),
  };
}

/** La richesse moyenne des villes vivantes. */
export function richesseMoyenne(state: WorldSimState): number {
  const { richesse } = state.economie;
  let somme = 0;
  let n = 0;
  for (let i = 0; i < richesse.length; i++) {
    if (!state.sites[i].founded) continue;
    somme += richesse[i];
    n += 1;
  }
  return n === 0 ? 1 : somme / n;
}

/** La ville tient-elle cette année deux liens fréquentés, de terre ou de mer ? */
function bienReliee(monde: MondeSim, eco: TravailEconomie, migrations: TravailMigrations, i: number): boolean {
  let n = 0;
  const voisins = monde.voisins[i];
  for (let v = 0; v < voisins.length; v++) {
    const d = monde.debutLiens[i] + v;
    // Les passages dans un sens seulement : l'échange est à peu près le même dans l'autre.
    if (eco.volume[d] + 2 * migrations.passages[d] >= TRAFIC_DE_FOIRE && ++n >= LIENS_DE_FOIRE) return true;
  }
  return false;
}

export function stepFoires(state: WorldSimState, year: number, monde: MondeSim, eco: TravailEconomie, migrations: TravailMigrations, emit: Emit): void {
  const depuis = state.routes?.foireDepuis;
  const serie = state.routes?.foireSerie;
  if (depuis === undefined || serie === undefined) return;
  const { richesse } = state.economie;
  const seuil = RICHESSE_DE_FOIRE * eco.richesseMoyenne;
  // Le premier indice de l'année, puis un sur cinq.
  for (let i = (PAS_DE_FOIRE - (year % PAS_DE_FOIRE)) % PAS_DE_FOIRE; i < depuis.length; i += PAS_DE_FOIRE) {
    const foire = depuis[i] !== null;
    if (!state.sites[i].founded) {
      serie[i] = 0;
      if (foire) finir(state, year, monde, i, depuis, emit, { kind: "ruine", because: state.population.ruinee[i] === null ? [] : [eventId("ruin", state.population.ruinee[i]!, monde.siteIds[i])] });
      continue;
    }
    // La série compte les années qui vont vers un changement ; un seul regard contraire la remet à zéro.
    const tient = richesse[i] > seuil && bienReliee(monde, eco, migrations, i);
    if (tient === foire) {
      serie[i] = 0;
      continue;
    }
    serie[i] += PAS_DE_FOIRE;
    if (serie[i] < ANNEES_DE_FOIRE) continue;
    serie[i] = 0;
    if (tient) {
      depuis[i] = year;
      emit({ kind: "fair_founded", year, siteId: monde.siteIds[i], stateId: etatDe(state, i) }, { kind: "commerce", because: [] });
    } else {
      const e = state.politique.maitre[i];
      finir(state, year, monde, i, depuis, emit, { kind: e >= 0 && eco.enGuerre[e] === 1 ? "guerre" : "declin", because: [] });
    }
  }
}

const etatDe = (state: WorldSimState, i: number): string | null => (state.politique.maitre[i] >= 0 ? state.states[state.politique.maitre[i]].id : null);

function finir(state: WorldSimState, year: number, monde: MondeSim, i: number, depuis: (number | null)[], emit: Emit, cause: Cause): void {
  const since = depuis[i]!;
  depuis[i] = null;
  emit({ kind: "fair_lost", year, siteId: monde.siteIds[i], stateId: etatDe(state, i), since }, cause);
}
