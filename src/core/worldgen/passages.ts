/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Les passages vus du jeu : quand
 * a lieu un passage dont on connaît les semaines, au calendrier du monde. Le
 * calcul des passages eux-mêmes vit dans `history/sim/passages.ts`.
 *
 * Pur et sans la simulation, pour que la scène l'importe.
 */
export const GENRES_DE_PASSAGE = ["foire", "pelerinage", "transhumance", "saisonniers", "refugies"] as const;
export type GenreDePassage = (typeof GENRES_DE_PASSAGE)[number];

export const SEMAINES_PAR_AN = 52;
const JOURS_PAR_SEMAINE = 7;

/** Où tombe l'année au lieu : le jour de scène `j` en est à `(j + decalage) / longueur`, 0 au cœur de l'hiver (`repereDeLAnnee`, `weather/sceneWeather.ts`). */
export interface RepereDeLAnnee {
  longueur: number;
  decalage: number;
}

/** Sans date réglée au calendrier, une année de 365 jours qui commence avec la partie : les foires reviennent quand même. */
export const REPERE_DE_REPLI: RepereDeLAnnee = { longueur: 365, decalage: 0 };

const partie = (x: number) => x - Math.floor(x);

/**
 * Un passage de ces semaines de l'année commence-t-il dans la semaine de jeu
 * de ce jour ? Une semaine de l'année tombe dans une seule semaine de jeu, chaque
 * année : ni sautée, ni doublée, quelle que soit la longueur de l'année.
 * `duree` : le nombre de semaines de jeu regardées d'un coup. `null` : toujours.
 */
export function passageEnCours(semaines: readonly number[] | null, jour: number, repere: RepereDeLAnnee = REPERE_DE_REPLI, duree = 1): boolean {
  if (semaines === null) return true;
  const debut = Math.floor(jour / JOURS_PAR_SEMAINE) * JOURS_PAR_SEMAINE;
  const phase = partie((debut + repere.decalage) / repere.longueur);
  // Un millième de jour de marge : la phase est un quotient, et un passage qui commence pile ce jour-là compte.
  return semaines.some((s) => (partie(s / SEMAINES_PAR_AN - phase + 1e-3 / repere.longueur) * repere.longueur) < JOURS_PAR_SEMAINE * duree);
}

/** Un passage que la ville reçoit, tel que son présent le garde (`history_present.passages`) : `from`, la ville que l'on fuit ou la foi que l'on suit. */
export interface PassageDeVille {
  genre: GenreDePassage;
  weeks: number[] | null;
  from: string | null;
}

/** Les passages que la ville reçoit la semaine de ce jour. */
export function passagesDuJour(passages: readonly PassageDeVille[] | undefined, jour: number, repere?: RepereDeLAnnee): PassageDeVille[] {
  return (passages ?? []).filter((p) => passageEnCours(p.weeks, jour, repere));
}

/** Le numéro de l'année où tombe ce jour, pour qu'un groupe d'une année ne soit pas celui de l'autre. */
export function anneeDuPassage(jour: number, repere: RepereDeLAnnee = REPERE_DE_REPLI): number {
  return Math.floor((jour + repere.decalage) / repere.longueur);
}
