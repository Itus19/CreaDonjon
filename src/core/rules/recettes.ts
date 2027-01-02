import { zEffectsBlockData, zSpellCastingBlockData, type SpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import type { CatalogueDeCompetences, LecteurDeCompetences } from "./competences";
import { nombresDUnSort } from "./competences";
import { effortDuSort, plafondDuSort, type Effort } from "./composer";
import { pointsAPayer } from "./magie";
import { HEURES_PAR_JOUR, type PratiqueGardee, type PratiqueSousDons } from "./pratique";
import { COUT_DU_NIVEAU } from "./pouvoirsMagiques";
import { raisonDEtreAPart, rangerUnSort, type SortARanger } from "./rangerUnSort";

/**
 * V5-32 (`specs/regles-sans-classes.md` §7.5) — les recettes : ce que coûte un
 * sort connu à qui le lance, le jet qui le découvre, les heures qui
 * l'affinent ou l'apprennent. Une recette est une fiche de sort ordinaire ;
 * seules ses heures d'étude vivent dans la pratique de chaque personne, sous
 * la clé du sort. Module PUR.
 */

const RECETTE = "recipe:";
export const cleDeRecette = (sort: string): string => `${RECETTE}${sort}`;
/** Les heures d'étude de chaque sort, sous la clé du sort. */
export const heuresDesRecettes = (heures: Readonly<Record<string, number>>): Record<string, number> => Object.fromEntries(Object.entries(heures).flatMap(([k, h]) => (k.startsWith(RECETTE) ? [[k.slice(RECETTE.length), h]] : [])));

// --- ce que le sort demande ---------------------------------------------------

/** Un sort tel que sa fiche le dit. */
export interface SortDuRuleset {
  cle: string;
  casting: Pick<SpellCastingBlockData, "level" | "school" | "recipe">;
  effects?: SortARanger["effects"];
}

/** Lu dans les blocs résolus d'une fiche ; `null` : ce n'est pas un sort jouable. */
export function lireLeSort(cle: string, blocs: ReadonlyMap<string, unknown> | undefined): (SortDuRuleset & { casting: SpellCastingBlockData }) | null {
  const casting = zSpellCastingBlockData.safeParse(blocs?.get("spell_casting"));
  if (!casting.success) return null;
  const effects = zEffectsBlockData.safeParse(blocs?.get("effects"));
  return { cle, casting: casting.data, ...(effects.success ? { effects: effects.data } : {}) };
}

/**
 * Ce qu'un sort engage : ce que dit sa fiche ; sinon le coût de son niveau, et
 * l'intention et l'élément où le jeu de règles le range (V5-39) ; faute de
 * mieux, la seule compétence qui canalise.
 */
export function recetteDuSort(catalogue: CatalogueDeCompetences, sort: SortDuRuleset): { cost: number; skills: string[] } {
  if (sort.casting.recipe) return sort.casting.recipe;
  const range = raisonDEtreAPart(catalogue, sort.cle) === null ? rangerUnSort(catalogue, sort.cle, sort) : null;
  return { cost: COUT_DU_NIVEAU[sort.casting.level] ?? COUT_DU_NIVEAU.at(-1)!, skills: range ?? catalogue.filter((c) => c.roles?.includes("channeling")).map((c) => c.key) };
}

/** Le DD et l'attaque d'un sort : le plus faible de ses éléments, et son intention. */
export function nombresDeLaRecette(l: Pick<LecteurDeCompetences, "lire">, skills: readonly string[]): { saveDc: number; attackBonus: number } {
  const intention = skills[0];
  if (intention === undefined) return { saveDc: 8, attackBonus: 0 };
  const elements = skills.length > 1 ? skills.slice(1) : [intention];
  const lus = elements.map((element) => nombresDUnSort(l, { element, intention }));
  return { saveDc: Math.min(...lus.map((x) => x.saveDc)), attackBonus: lus[0]!.attackBonus };
}

/** Les heures d'étude, par point de coût : pour savoir la lancer, pour l'affiner d'un point, puis de deux *(choix maison)*. */
export const HEURES_PAR_POINT = { apprise: 4, affinee: 12, maitrisee: 36 } as const;
export const heuresPourApprendre = (cout: number): number => cout * HEURES_PAR_POINT.apprise;
/** Les points que l'étude a retirés à ce sort. */
export const affinage = (cout: number, heures: number): 0 | 1 | 2 => (heures >= cout * HEURES_PAR_POINT.maitrisee ? 2 : heures >= cout * HEURES_PAR_POINT.affinee ? 1 : 0);

export type SourceDePret = "foi" | "pacte";

export interface PrixDUnSort {
  /** Son coût une fois affiné, celui qu'on compare au plafond ; un point au moins. */
  cout: number;
  /** Ce qui sort vraiment de la réserve : un petit sort finit par ne plus rien coûter. */
  points: number;
  effort: Effort;
  skills: string[];
  /** V5-34, V5-35 : un sort prêté, par un dieu ou par une puissance ; il se paie en Faveur ou en crédit, et ne se force pas. */
  pret?: SourceDePret;
}

export function prixDuSort(catalogue: CatalogueDeCompetences, l: Pick<LecteurDeCompetences, "propres">, sort: SortDuRuleset, heures: number, /** V5-36 : ce que le lieu et le rituel ajoutent au plafond. */ renfort = 0): PrixDUnSort {
  const { cost, skills } = recetteDuSort(catalogue, sort);
  const cout = Math.max(1, cost - affinage(cost, heures));
  return { cout, points: pointsAPayer(cout, skills.map((k) => l.propres[k] ?? 0)), effort: effortDuSort(cout, (skills.length > 0 ? plafondDuSort(l, skills) : 0) + renfort), skills };
}

// --- la découverte ------------------------------------------------------------

/** Le DD de la découverte, du sort qu'on force et du parchemin trop fort : 10 + le coût. */
export const ddDuCout = (cout: number): number => 10 + cout;
/** V5-33 : le temps d'un essai, une heure par point, huit au plus *(chiffre maison)*. */
export const minutesDeRecherche = (cout: number): number => Math.min(8, Math.max(1, cout)) * 60;

// --- l'étude ------------------------------------------------------------------

/** D'où l'on étudie un sort : une personne qui le sait (et ce qu'elle y a passé d'heures), un parchemin, ou soi-même quand on le sait déjà. */
export type SourceDEtude = { kind: "teacher"; heures: number } | { kind: "scroll" } | { kind: "alone" };
export const RENDEMENT = { teacher: 2, scroll: 1.5, alone: 1 } as const;

export interface Etude {
  pratique: PratiqueGardee;
  jours: number;
  heures: number;
  /** Le sort vient d'être appris. */
  appris: boolean;
  avant: 0 | 1 | 2;
  apres: 0 | 1 | 2;
  /** La source n'a plus rien à en dire. */
  epuise: boolean;
}

/**
 * Des journées d'étude d'un sort, comme un entraînement : huit heures par
 * jour, toutes compétences ensemble. Un parchemin mène jusqu'à savoir le
 * lancer ; une personne, jusqu'où elle-même l'a étudié ; seul·e, on affine ce
 * qu'on sait déjà.
 */
export function etudierUnSort(p: { pratique: PratiqueGardee | undefined; sort: string; cout: number; source: SourceDEtude; jours: number; depuis: number; dons?: PratiqueSousDons; /** Il le savait déjà sans l'avoir étudié. */ connu: boolean }): Etude {
  const cle = cleDeRecette(p.sort);
  const seuil = heuresPourApprendre(p.cout);
  const debut = p.pratique ?? { hours: {} };
  // Qui le sait déjà l'a appris un jour : ses heures partent au moins de là.
  const acquises = Math.max(debut.hours[cle] ?? 0, p.connu ? seuil : 0);
  const plafond = Math.min(p.cout * HEURES_PAR_POINT.maitrisee, p.source.kind === "scroll" ? seuil : p.source.kind === "teacher" ? Math.max(seuil, p.source.heures) : p.connu ? Infinity : 0);
  const parHeure = RENDEMENT[p.source.kind] * (p.dons?.facteur ?? 1);
  const parJour = p.dons?.heuresParJour ?? HEURES_PAR_JOUR;
  let total = acquises;
  let jours = 0;
  let jour = debut.day;
  while (jours < p.jours && total < plafond && parHeure > 0) {
    const key = `scene:${p.depuis + jours}`;
    const deja = jour?.key === key ? jour.hours : 0;
    const passees = Math.min(Math.max(0, parJour - deja), (plafond - total) / parHeure);
    total = Math.round((total + passees * parHeure) * 100) / 100;
    jour = { key, hours: Math.round((deja + passees) * 100) / 100 };
    jours += 1;
  }
  return {
    pratique: total > 0 ? { ...debut, hours: { ...debut.hours, [cle]: total }, ...(jour ? { day: jour } : {}) } : debut,
    jours,
    heures: Math.round((total - acquises) * 100) / 100,
    appris: !p.connu && total >= seuil,
    avant: affinage(p.cout, acquises),
    apres: affinage(p.cout, total),
    epuise: total >= plafond,
  };
}
