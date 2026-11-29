import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { InterestEntry, InterestKey, InterestPosture } from "./interests";

/**
 * V3.2-40 — Ce qu'on vit et ce qu'on montre (specs/vie-du-monde.md §10.3).
 *
 * Quand le goût d'une personne heurte la norme de sa ville, le moteur
 * choisit, à graine fixe, ce qu'elle en fait : se conformer, cacher (une
 * façade : la valeur montrée s'aligne sur la norme), assumer, militer.
 * Même mécanique que l'attitude perçue (ADR 0111) : la valeur vécue reste
 * côté serveur, la montrée part à l'écran.
 *
 * Le juste milieu : par défaut on montre ce qu'on vit. Une façade demande à
 * la fois un ÉCART avec la norme (le goût la heurte franchement) et une
 * PRESSION (une norme marquée, que l'emprise fait respecter). Le septième
 * pôle `frankness_concealment` pèse : une personne franche assume, une
 * personne dissimulatrice cache même sans grand risque. L'indépendance
 * pousse à militer, le goût de l'autorité à se conformer, la prudence à
 * cacher. Les poids sont calibrés par les tests de répartition
 * (`facade.test.ts`) ; les seuils exacts se règleront en jouant.
 *
 * Module PUR.
 */

/** Sous cet écart (sur 200), le goût ne heurte pas assez la norme pour qu'on en fasse quoi que ce soit. */
export const ECART_MIN = 60;

/** Sous cette pression, il n'y a rien à craindre : on vit comme on veut, sans posture. */
export const PRESSION_MIN = 0.15;

export interface FacadeInput {
  /** Valeur vécue de l'intérêt, −100..100. */
  lived: number;
  /** Norme de la ville pour cet intérêt, −100 (condamné) .. +100 (valorisé). */
  norm: number;
  /** Emprise du régime (valeur du jour), −100..100. */
  grip: number;
  /** Pôles de la personne, −100..100 (absents : 0). */
  frankness: number;
  authority: number;
  impulse: number;
  seed: number;
}

export interface FacadeResult {
  posture: InterestPosture | null;
  shown: number | null;
}

const RIEN: FacadeResult = { posture: null, shown: null };

/** La pression d'une norme : sa force fois l'emprise qui la fait respecter, de 0 à 1. */
export function pressionDeLaNorme(norm: number, grip: number): number {
  return (Math.abs(norm) / 100) * ((grip + 100) / 200);
}

export function facadeFor(input: FacadeInput): FacadeResult {
  const { lived, norm, grip } = input;
  const heurte = (lived > 0 && norm < 0) || (lived < 0 && norm > 0);
  const ecart = Math.abs(lived - norm);
  if (!heurte || ecart < ECART_MIN) return RIEN;

  const pression = pressionDeLaNorme(norm, grip);
  const franchise = input.frankness / 100;
  const autorite = input.authority / 100;
  const prudence = -input.impulse / 100;
  const force = Math.min(1, (ecart - ECART_MIN) / 100);

  // Sans pression, seule une personne très dissimulatrice se compose une façade.
  if (pression < PRESSION_MIN) {
    if (franchise > -0.5) return RIEN;
    const rng = new SeededRng(input.seed);
    return rng.nextInt(100) < 25 ? { posture: "hide", shown: norm } : RIEN;
  }

  const poids: Record<InterestPosture, number> = {
    hide: Math.max(0, pression * 1.4 - franchise * 0.8 + prudence * 0.3 - 0.35),
    militate: Math.max(0, force * 0.5 - autorite * 0.5 + franchise * 0.3 - 0.3) * (0.4 + pression),
    conform: Math.max(0, pression * 0.6 + autorite * 0.6 - 0.3),
    assume: Math.max(0.05, 0.9 - pression * 0.6 + franchise * 0.5),
  };
  const ordre: InterestPosture[] = ["hide", "militate", "conform", "assume"];
  const total = ordre.reduce((s, p) => s + poids[p], 0);
  const rng = new SeededRng(input.seed);
  let tirage = (rng.nextInt(1_000_000) / 1_000_000) * total;
  for (const posture of ordre) {
    tirage -= poids[posture];
    if (tirage < 0) return { posture, shown: posture === "hide" ? norm : null };
  }
  return { posture: "assume", shown: null };
}

/** Les normes d'une ville : seules les entrées non nulles, comme les intérêts. */
export type InterestNorms = Partial<Record<InterestKey, number>>;

export interface PersonForFacade {
  /** Une graine propre à la personne (dérivée de son identifiant). */
  seed: number;
  interests: readonly InterestEntry[];
  frankness: number;
  authority: number;
  impulse: number;
}

/**
 * Recalcule la valeur montrée et la posture de chaque intérêt d'une
 * personne, d'après les normes et l'emprise de sa ville. Sans ville connue
 * (`norms` à `null`), personne ne compose de façade : on montre ce qu'on vit.
 * La graine de chaque intérêt dérive de celle de la personne et de sa clé :
 * même personne, même ville, même choix.
 */
export function applyFacades(person: PersonForFacade, city: { norms: InterestNorms; grip: number } | null): InterestEntry[] {
  return person.interests.map((entry) => {
    const { key, value } = entry;
    if (!city) return { key, value };
    const result = facadeFor({
      lived: value,
      norm: city.norms[key] ?? 0,
      grip: city.grip,
      frankness: person.frankness,
      authority: person.authority,
      impulse: person.impulse,
      seed: deriveSeed(person.seed, "facade", key),
    });
    return {
      key,
      value,
      ...(result.shown !== null && result.shown !== value ? { shown: result.shown } : {}),
      ...(result.posture ? { posture: result.posture } : {}),
    };
  });
}
