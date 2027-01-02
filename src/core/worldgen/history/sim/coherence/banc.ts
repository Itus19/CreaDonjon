import type { AbstractWorld } from "../../../world";
import type { Couche } from "../couches";
import type { WorldSimState } from "../etat";
import { LASSITUDE_AN } from "../guerres";
import { indexerMonde, type MondeSim } from "../monde";
import { migrer, travailMigrations } from "../migrations";
import { runSimulation, type Simulation } from "../pas";
import { STOCK_MAX } from "../recoltes";
import { dureeDUnEtalon } from "./etalon";

/**
 * V4-223 (ticket, spec §12.8, §12.9, §13.9) — le banc de cohérence. Chaque
 * couche a ses tests ; le banc vérifie qu'ensemble elles restent plausibles.
 * Il simule l'histoire sur plusieurs mondes, relève en passant ce que
 * l'état final ne garde pas (population par an, part des États en guerre,
 * richesse de chaque ville par an, famines nées près de greniers pleins,
 * migrations), puis évalue une liste de vérifications rangées par thème
 * (`sim/coherence/`). Chaque thème des tickets 07, 08, 09 et 11 ajoute ses
 * vérifications à la liste, sans toucher au script.
 *
 * Le banc mesure, il ne corrige pas : un écart se note dans le ticket avec
 * le ticket qui le reprend. Pur : ni base, ni réseau, ni fichier.
 */

/** Ce que le banc relève année par année, pendant la simulation. */
export interface Releve {
  /** Nombre de villes (indices du monde simulé). */
  n: number;
  /** Population du monde à la fin de chaque année simulée. */
  pop: Float64Array;
  /** Part des États vivants en guerre, chaque année. */
  enGuerre: Float64Array;
  /** Villes vivantes cumulées sur toutes les années (le dénominateur « par ville et par siècle »). */
  villesAnnees: number;
  /** Richesse de chaque ville à la fin de chaque année (`annee × n + i`), 0 pour une ville pas fondée. */
  richesse: Float32Array;
  /** Famines nées dans l'année, et celles d'entre elles nées dans une ville aux liens tous ouverts, avec une voisine aux greniers pleins. */
  faminesNees: number;
  faminesPresDeGreniersPleins: number;
  /** Par guerre en cours (clé `début:attaquant:défenseur`) : 1 dès qu'une année de guerre a tué (sa lassitude n'est plus un multiple de `LASSITUDE_AN`). */
  guerresVues: Map<string, number>;
  /** Les migrations rejouées sur une copie de l'état, tous les cent ans : population avant, et écart absolu après. */
  migrationsAvant: number;
  migrationsEcart: number;
  /** V4-219 — les hausses de la part asservie d'une ville, et celles qu'aucune entrée de l'année n'explique. */
  haussesDeServitude: number;
  haussesSansEntree: number;
  /** V5-17 — la population de chaque ville à la moitié de l'histoire, 0 pour une ville pas fondée. */
  aMiHistoire: Float64Array;
}

/** Une simulation passée au banc : le monde, la durée, le résultat et le relevé. */
export interface Passage {
  /** Le monde de départ, sa graine comprise. */
  world: AbstractWorld;
  annees: number;
  sim: Simulation;
  releve: Releve;
  /** Le temps par couche (ms), sur une deuxième simulation à moteur chaud ; seulement si demandé. */
  chrono?: Partial<Record<Couche, number>>;
  /** V4-264 : ce que dure un étalon sur cette machine (ms), relevé avec le chronomètre. */
  etalon?: number;
}

/** Les migrations se rejouent tous les tant d'années. */
const PAS_DES_MIGRATIONS = 100;

/** Une ville affamée dont une voisine a ses greniers à 95 % de leur plafond (`STOCK_MAX` années de besoin). */
const GRENIERS_PLEINS = 0.95 * STOCK_MAX;

/**
 * Rejoue les migrations de l'année sur une copie de l'état et rend la
 * population avant et l'écart absolu après. Une ville sans voisine fondée
 * perd la moitié de ses fuyards par construction (morts en chemin,
 * `migrations.ts`) : elle est mise de côté, le reste doit se conserver.
 */
function rejouerLesMigrations(state: WorldSimState, year: number, monde: MondeSim): { avant: number; ecart: number } {
  const copie = structuredClone(state);
  const n = monde.siteIds.length;
  for (let i = 0; i < n; i++) {
    if (!copie.sites[i].founded) continue;
    if (!monde.voisins[i].some((j) => copie.sites[j].founded)) copie.sites[i].founded = false;
  }
  let avant = 0;
  for (let i = 0; i < n; i++) if (copie.sites[i].founded) avant += copie.population.pop[i];
  migrer(copie, year, monde, travailMigrations(monde, copie.population.nbParts), () => undefined);
  let apres = 0;
  for (let i = 0; i < n; i++) if (copie.sites[i].founded) apres += copie.population.pop[i];
  return { avant, ecart: Math.abs(apres - avant) };
}

/** Simule l'histoire d'un monde et relève ce que les vérifications lisent. */
export function passer(world: AbstractWorld, annees: number, options: { chrono?: boolean } = {}): Passage {
  const monde = indexerMonde(world);
  const n = monde.siteIds.length;
  const releve: Releve = {
    n,
    pop: new Float64Array(annees),
    enGuerre: new Float64Array(annees),
    villesAnnees: 0,
    richesse: new Float32Array(annees * n),
    faminesNees: 0,
    faminesPresDeGreniersPleins: 0,
    guerresVues: new Map(),
    migrationsAvant: 0,
    migrationsEcart: 0,
    haussesDeServitude: 0,
    haussesSansEntree: 0,
    aMiHistoire: new Float64Array(n),
  };
  let debut: number | null = null;
  const enGuerre = new Set<number>();
  const asservis = new Float64Array(n);
  const sim = runSimulation(world, {
    years: annees,
    onYear: (state, year) => {
      debut ??= state.startYear;
      const k = year - debut;
      if (k < 0 || k >= annees) return;
      const pop = state.population.pop;
      const rec = state.recoltes;
      let total = 0;
      const s = state.servitude;
      for (let i = 0; s !== undefined && i < n; i++) {
        if (k > 0 && s.asservis[i] > asservis[i] + 1e-9) {
          releve.haussesDeServitude += 1;
          if (s.entreeEn[i] !== year) releve.haussesSansEntree += 1;
        }
        asservis[i] = s.asservis[i];
      }
      for (let i = 0; i < n; i++) {
        if (!state.sites[i].founded) continue;
        total += pop[i];
        if (k === annees >> 1) releve.aMiHistoire[i] = pop[i];
        releve.villesAnnees += 1;
        releve.richesse[k * n + i] = state.economie.richesse[i];
        if (rec.famineDebut[i] !== year) continue;
        releve.faminesNees += 1;
        if (state.economie.ouverture[i] < 0.999) continue;
        const manque = rec.manque[i] * pop[i];
        const pleine = monde.voisins[i].some((j) => state.sites[j].founded && rec.stock[j] >= GRENIERS_PLEINS * pop[j] && rec.stock[j] - pop[j] >= manque);
        if (pleine) releve.faminesPresDeGreniersPleins += 1;
      }
      releve.pop[k] = total;
      enGuerre.clear();
      for (const w of state.guerres.enCours) {
        for (const e of [...w.chefs, ...w.allies[0], ...w.allies[1]]) enGuerre.add(e);
        // L'année de la déclaration, on ne se bat pas encore (`stepGuerres`) : elle ne dit rien des morts.
        if (w.debut === year) continue;
        // Sans morts, chaque année ajoute exactement `LASSITUDE_AN` à chaque camp ; les pertes y ajoutent leur part.
        const cle = `${w.debut}:${w.chefs[0]}:${w.chefs[1]}`;
        const tue = w.lassitude.some((l) => Math.abs(l / LASSITUDE_AN - Math.round(l / LASSITUDE_AN)) > 1e-6) ? 1 : 0;
        releve.guerresVues.set(cle, Math.max(releve.guerresVues.get(cle) ?? 0, tue));
      }
      const vivants = state.states.filter((s) => s.founded).length;
      releve.enGuerre[k] = enGuerre.size / Math.max(1, vivants);
      if (k > 0 && k % PAS_DES_MIGRATIONS === 0) {
        const m = rejouerLesMigrations(state, year + 1, monde);
        releve.migrationsAvant += m.avant;
        releve.migrationsEcart += m.ecart;
      }
    },
  });
  if (!options.chrono) return { world, annees, sim, releve };
  const chrono: Partial<Record<Couche, number>> = {};
  runSimulation(world, { years: annees, chrono });
  return { world, annees, sim, releve, chrono, etalon: dureeDUnEtalon() };
}

/** Une mesure : un compte sur un total, pour qu'on puisse l'agréger sur plusieurs mondes (Σ compte / Σ total). Un total nul : sans objet. */
export interface Mesure {
  compte: number;
  total: number;
  /** Ce qu'il faut savoir pour lire l'écart : une liste « a, b » (les genres en faute, par exemple), unie sur les mondes. */
  detail?: string;
}

/** Une fourchette ; sans borne, la ligne se lit sans juger. */
export interface Fourchette {
  min?: number;
  max?: number;
}

/**
 * Une vérification : une mesure sur une simulation, et sa fourchette. Les
 * fourchettes sont celles des specs, jamais resserrées pour faire passer le
 * banc. `court` (moins de mille ans, la colonne « 300 ans » du §12.8) et
 * `long` remplacent `min` et `max` quand la spec distingue les durées.
 */
export interface Verification extends Fourchette {
  cle: string;
  libelle: string;
  mesure(passage: Passage): Mesure;
  court?: Fourchette;
  long?: Fourchette;
  /** La valeur s'affiche en pour cent. */
  pourcent?: boolean;
  /** Une règle et non un réglage : vraie sur toute graine, le test léger l'exige. */
  invariant?: boolean;
  /** `max` : la pire valeur d'un monde (un garde-fou), au lieu de Σ compte / Σ total. */
  agregat?: "max";
  /** Mesurée seulement sur les passages qui ont un chronomètre (le budget, sur Anteau). */
  chrono?: boolean;
}

/** La fourchette qui vaut pour une durée simulée. */
export function fourchetteDe(v: Verification, annees: number): Fourchette {
  const parDuree = annees < 1_000 ? v.court : v.long;
  return parDuree ?? { ...(v.min !== undefined ? { min: v.min } : {}), ...(v.max !== undefined ? { max: v.max } : {}) };
}

export interface Resultat {
  cle: string;
  libelle: string;
  /** `null` : sans objet (aucun total sur ces mondes). */
  valeur: number | null;
  fourchette: Fourchette;
  ecart: boolean;
  pourcent: boolean;
  invariant: boolean;
  detail?: string;
}

/** Évalue une vérification sur des passages de même durée, agrégés (Σ compte / Σ total). */
export function evaluer(v: Verification, passages: readonly Passage[]): Resultat {
  const annees = passages[0]?.annees ?? 0;
  const fourchette = fourchetteDe(v, annees);
  let compte = 0;
  let total = 0;
  let pire: number | null = null;
  const details: string[] = [];
  for (const p of passages) {
    if (v.chrono && p.chrono === undefined) continue;
    const m = v.mesure(p);
    compte += m.compte;
    total += m.total;
    if (m.total > 0) pire = Math.max(pire ?? -Infinity, m.compte / m.total);
    if (m.detail) details.push(m.detail);
  }
  const valeur = v.agregat === "max" ? pire : total > 0 ? compte / total : null;
  const ecart = valeur !== null && ((fourchette.min !== undefined && valeur < fourchette.min) || (fourchette.max !== undefined && valeur > fourchette.max));
  // Les détails des mondes sont des listes « a, b » : on en garde l'union, triée.
  const detail = [...new Set(details.flatMap((d) => d.split(", ")))].sort().join(", ");
  return { cle: v.cle, libelle: v.libelle, valeur, fourchette, ecart, pourcent: v.pourcent === true, invariant: v.invariant === true, ...(detail ? { detail } : {}) };
}
