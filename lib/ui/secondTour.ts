import { ordreDuPremierRound, type SecondTourDansLOrdre } from "@/src/core/rules/roublard";

/**
 * V4-126 (esquisse A) — l'ordre du tour tel qu'un écran le montre au round 1 :
 * chaque ligne, plus une ligne « 2e tour » par Voleur, à son rang moins 10.
 * `actif` : la ligne du tour en cours (le second tour quand il est ouvert et
 * que c'est la ligne du Voleur). Hors du round 1, ou sans second tour, l'ordre
 * tel quel. Ne charge rien.
 */
export interface EntreeDOrdre<T> {
  participant: T;
  /** `true` : la ligne « 2e tour » (à rendre en pointillés, avec l'étiquette). */
  second: boolean;
  /** Le rang affiché : l'Initiative du participant, ou celui du second tour. */
  initiative: number | null;
  actif: boolean;
  /** Une clé React stable. */
  cle: string;
}

export function ordreAvecSecondsTours<T extends { id: string; initiative: number | null }>(
  participants: readonly T[],
  secondsTours: readonly SecondTourDansLOrdre[],
  tour: { turnIndex: number; enCours: boolean }
): EntreeDOrdre<T>[] {
  const entrees = secondsTours.length > 0 ? ordreDuPremierRound(participants.map((p) => p.initiative), secondsTours) : participants.map((_, index) => ({ index, second: false }));
  const enSecond = secondsTours.find((s) => s.index === tour.turnIndex)?.ouvert === true;
  return entrees.flatMap((e) => {
    const participant = participants[e.index];
    if (!participant) return [];
    const rang = e.second ? (secondsTours.find((s) => s.index === e.index)?.rang ?? null) : participant.initiative;
    return [{ participant, second: e.second, initiative: rang, actif: tour.enCours && e.index === tour.turnIndex && e.second === enSecond, cle: e.second ? `${participant.id}:second` : participant.id }];
  });
}

/** Les seconds tours de la vue des joueuses (champ `secondTour` de chaque ligne), en index de l'ordre trié. */
export function secondsToursDeLaVue(participants: readonly { secondTour?: { rang: number; ouvert: boolean } }[]): SecondTourDansLOrdre[] {
  return participants.flatMap((p, index) => (p.secondTour ? [{ index, ...p.secondTour }] : []));
}
