import { relationshipAxisLabel, bandTierFor } from "./bands";
import type { RelationshipAxisKey } from "./keys";
import type { Axes } from "./perception";

/**
 * V3.2-61 (ADR 0120 §6) — « Envers toi » : ce que la personne laisse voir
 * envers le personnage, axe par axe, en barres continues avec une zone floue.
 *
 * Ce qui part au client, pour chaque axe : la valeur PERÇUE (la façade
 * l'emporte sur le ressenti, ADR 0111) arrondie à 5, une largeur de flou, et
 * le mot de sa bande. La valeur ressentie ne sort jamais d'ici quand une
 * façade la couvre (règle 5). Un axe que rien n'a jamais touché reste
 * inconnu (`valeur: null`), pas « neutre ».
 *
 * L'attirance se montre seulement positive ; sinon `null`, que l'écran dit
 * « rien de perceptible » (ADR 0111, l'affichage permanent vient d'ADR 0120).
 *
 * Module PUR.
 */

/** La largeur de la zone floue, sur l'échelle −100..100 : un peu moins d'une bande. Elle se resserrera quand le moteur saura la régler. */
export const FLOU_PAR_DEFAUT = 15;

/** L'ordre de l'écran : l'amitié d'abord, comme l'anneau. */
export const AXES_ENVERS_TOI = ["friendship_hostility", "trust_distrust", "respect_contempt", "fear_assurance", "debt_independence", "interest_indifference"] as const satisfies readonly RelationshipAxisKey[];

export interface AxePercu {
  axis: RelationshipAxisKey;
  /** Arrondie à 5 ; `null` : rien n'est connu de cet axe. */
  valeur: number | null;
  flou: number;
  mot: string | null;
}

export interface EnversToi {
  axes: AxePercu[];
  /** `null` : rien de perceptible. */
  attirance: AxePercu | null;
}

const arrondi5 = (v: number) => Math.max(-100, Math.min(100, Math.round(v / 5) * 5)) + 0;

function axePercu(axis: RelationshipAxisKey, ressenti: Axes | null, facade: Axes | null, flou: number): AxePercu {
  const brut = facade?.[axis] ?? ressenti?.[axis];
  if (brut === undefined) return { axis, valeur: null, flou: 0, mot: null };
  // Le mot se tire de la valeur perçue brute : l'arrondi ne doit pas faire changer de bande.
  return { axis, valeur: arrondi5(brut), flou, mot: relationshipAxisLabel(axis, brut) };
}

export function enversToi(ressenti: Axes | null, facade: Axes | null, flou: number = FLOU_PAR_DEFAUT): EnversToi | null {
  if (!ressenti && !facade) return null;
  const attirance = axePercu("attraction_repulsion", ressenti, facade, flou);
  const positive = attirance.valeur !== null && ["slight_pos", "strong_pos", "extreme_pos"].includes(bandTierFor(facade?.attraction_repulsion ?? ressenti?.attraction_repulsion ?? 0));
  return {
    axes: AXES_ENVERS_TOI.map((axis) => axePercu(axis, ressenti, facade, flou)),
    attirance: positive ? attirance : null,
  };
}
