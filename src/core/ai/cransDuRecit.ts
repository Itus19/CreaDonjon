import type { CranConte } from "../campaigns/recit";

/**
 * V4-17 (ADR 0148) — Ce que chaque cran change au récit, et rien d'autre : la
 * longueur demandée, la matière donnée au modèle, et le conseil d'un cran
 * d'après la vitesse relevée. Le moteur ne lit jamais ce fichier : le même tour
 * donne le même résultat de jeu à tous les crans.
 */

/** Les sections du contexte qui dépendent du cran. Le reste (lieu, personnage, présents, faits, action) y entre toujours. */
export type SectionDuCran =
  | "description-du-lieu"
  | "plan"
  | "ailleurs"
  | "la-rue"
  | "actions-precedentes"
  | "pieces"
  | "quetes"
  | "wiki";

export interface ReglageDuCran {
  /** La longueur demandée, en mots. Un échange bref reste plus court. */
  mots: { min: number; max: number };
  /**
   * Un garde-fou contre une sortie qui s'emballe, en jetons, pas une longueur
   * visée : un modèle qui réfléchit malgré la consigne y compte ses pensées.
   */
  jetonsMax: number;
  /** Le budget de la consigne système, hors registre, contenus matures et précisions de la table, en jetons. */
  budgetConsigne: number;
  /** Le budget du contexte du tour, en jetons. */
  budgetContexte: number;
  sections: ReadonlySet<SectionDuCran>;
  /** Combien de récits passés le modèle relit. */
  narrations: number;
  /** Combien de présents sont décrits. */
  presents: number;
  /** V4-81 — combien de détails de nature, dehors (`natureARaconter`). */
  nature: number;
  /** Vrai : la description, le tempérament et ce qu'on a remarqué de chaque présent ; faux : qui il est, en quelques mots. */
  presentsDetailles: boolean;
  /** V4-19 — le plafond de chaque section, en caractères (le noyau n'a pas de tokeniseur). `specs/module-joueur-et-solo.md` §B5.4. */
  plafonds: PlafondsDuCran;
}

/** Une section absente d'un cran garde un plafond : c'est `sections` qui dit si elle entre. */
export interface PlafondsDuCran {
  apparence: number;
  description: number;
  plan: number;
  pieces: number;
  laRue: number;
  quetes: number;
  presents: number;
  ailleurs: number;
  recit: number;
  recitAncien: number;
  actions: number;
  carte: number;
  indices: number;
}

export const CRANS_DU_RECIT: Record<CranConte, ReglageDuCran> = {
  petit: {
    mots: { min: 80, max: 150 },
    jetonsMax: 700,
    budgetConsigne: 600,
    budgetContexte: 900,
    sections: new Set(),
    narrations: 0,
    presents: 5,
    nature: 1,
    presentsDetailles: false,
    plafonds: { apparence: 0, description: 0, plan: 0, pieces: 0, laRue: 0, quetes: 0, presents: 800, ailleurs: 0, recit: 0, recitAncien: 0, actions: 0, carte: 400, indices: 200 },
  },
  moyen: {
    mots: { min: 150, max: 250 },
    jetonsMax: 1200,
    budgetConsigne: 700,
    budgetContexte: 2000,
    sections: new Set<SectionDuCran>(["description-du-lieu", "plan", "ailleurs", "la-rue", "actions-precedentes"]),
    narrations: 1,
    presents: 8,
    nature: 2,
    presentsDetailles: true,
    plafonds: { apparence: 300, description: 800, plan: 400, pieces: 0, laRue: 300, quetes: 0, presents: 1600, ailleurs: 300, recit: 1500, recitAncien: 0, actions: 400, carte: 600, indices: 300 },
  },
  grand: {
    mots: { min: 300, max: 400 },
    jetonsMax: 2048,
    budgetConsigne: 900,
    budgetContexte: 4000,
    sections: new Set<SectionDuCran>(["description-du-lieu", "plan", "ailleurs", "la-rue", "actions-precedentes", "pieces", "quetes", "wiki"]),
    narrations: 4,
    presents: 12,
    nature: 3,
    presentsDetailles: true,
    plafonds: { apparence: 500, description: 1500, plan: 600, pieces: 300, laRue: 300, quetes: 800, presents: 3600, ailleurs: 400, recit: 2400, recitAncien: 800, actions: 600, carte: 800, indices: 400 },
  },
};

/** Le noyau n'a pas de tokeniseur : en français, un jeton fait environ 3,5 caractères (compté serré, pour ne pas déborder). */
const CARACTERES_PAR_JETON = 3.5;
/** En français, un mot fait environ un jeton et demi. */
const JETONS_PAR_MOT = 1.5;

export function jetonsEstimes(texte: string): number {
  return Math.ceil(texte.length / CARACTERES_PAR_JETON);
}

/** Un récit déjà écrit : combien de jetons, en combien de temps (attente de la lecture du contexte comprise). */
export interface MesureDeRecit {
  ms: number;
  jetons: number;
}

export interface ConseilDeCran {
  cran: CranConte;
  /** Mots par seconde, tout compris ; absent quand le conseil vient d'appels sans réponse. */
  motsParSeconde: number | null;
}

/** L'attente visée pour un tour entier : sous le délai de 45 s d'un fournisseur distant ; en local rien ne coupe (V4-18), mais on attend quand même. */
const ATTENTE_VISEE_S = 40;
/** En dessous, un seul appel lent ou rapide ferait changer le conseil. */
const MESURES_MIN = 2;

/**
 * Le plus grand cran dont le récit tient dans l'attente visée, d'après la
 * vitesse médiane des derniers récits. Quand la plupart des derniers appels
 * n'ont rien rendu (délai dépassé), c'est `petit` : une machine trop lente ne
 * laisse justement aucune mesure. `null` : pas assez de récits pour le dire.
 */
export function conseillerCran(params: { mesures: readonly MesureDeRecit[]; appels: number; appelsSansReponse: number }): ConseilDeCran | null {
  if (params.appels >= MESURES_MIN && params.appelsSansReponse * 2 > params.appels) return { cran: "petit", motsParSeconde: null };
  const vitesses = params.mesures
    .filter((m) => m.ms > 0 && m.jetons > 0)
    .map((m) => m.jetons / JETONS_PAR_MOT / (m.ms / 1000))
    .sort((a, b) => a - b);
  if (vitesses.length < MESURES_MIN) return null;
  const milieu = Math.floor(vitesses.length / 2);
  const motsParSeconde = vitesses.length % 2 === 1 ? vitesses[milieu]! : (vitesses[milieu - 1]! + vitesses[milieu]!) / 2;
  const tient = (cran: CranConte) => CRANS_DU_RECIT[cran].mots.max / motsParSeconde <= ATTENTE_VISEE_S;
  return { cran: tient("grand") ? "grand" : tient("moyen") ? "moyen" : "petit", motsParSeconde };
}
