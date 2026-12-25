import type { GenreDeRencontre } from "../voyage/rencontre";
import { advanceTime, type GameTime } from "./scene";

/**
 * V3.2-229 (ADR 0139) — Un sommeil peut être interrompu, en ville comme sur
 * la route. Chaque heure de sommeil peut porter un événement de la nuit
 * (tiré à graine fixe par l'appelant : la ville, la route) ; le premier qui
 * réveille le personnage arrête le sommeil à cette heure.
 *
 * Règles 2024 (SRD 5.2.1, « Long Rest ») : un repos long est interrompu par
 * l'initiative, un sort, des dégâts ou une heure d'effort ; s'il a duré au
 * moins une heure, il vaut un repos court ; on peut le reprendre aussitôt,
 * avec une heure de plus par interruption. Fonctions pures.
 */

export interface EvenementDeNuit {
  phrase: string;
  /** DD de Perception passive pour qu'il réveille ; `null` : il réveille toujours (une attaque). */
  reveil: number | null;
  /** Une rencontre hostile de la route, à faire prendre corps (V3.2-227). */
  rencontre?: { genre: GenreDeRencontre; seed: number };
}

export interface NuitCoupee {
  /** Minutes dormies avant le réveil. */
  minutesDormies: number;
  evenement: EvenementDeNuit;
  /** L'heure du réveil. */
  reveil: GameTime;
}

/**
 * Le premier événement qui réveille le personnage, ou `null` : la nuit va à
 * son terme. Un bruit plus faible que sa Perception passive ne le réveille
 * pas. Seules les heures pleines portent un événement.
 */
export function premierReveil(p: {
  debut: GameTime;
  minutes: number;
  perceptionPassive: number;
  tirer: (fin: GameTime) => EvenementDeNuit | null;
  /** V4-110 (`hearing.none`, Assourdi) : aucun bruit ne le réveille ; une attaque (réveil `null`) le réveille toujours. */
  sourd?: boolean;
  /** V4-97 : une garde à gages veille ; un bruit sans danger ne réveille pas le personnage (une attaque, si). */
  veille?: boolean;
}): NuitCoupee | null {
  for (let dormies = 60; dormies <= p.minutes; dormies += 60) {
    const fin = advanceTime(p.debut, dormies);
    const ev = p.tirer(fin);
    if (!ev) continue;
    if (ev.reveil !== null && (p.sourd || p.veille || p.perceptionPassive < ev.reveil)) continue;
    return { minutesDormies: dormies, evenement: ev, reveil: fin };
  }
  return null;
}

/** Au moins une heure de sommeil avant l'interruption : les bénéfices d'un repos court. */
export function valeurReposCourt(minutesDormies: number): boolean {
  return minutesDormies >= 60;
}

/** Un repos long repris après des interruptions : ce qui reste à dormir, plus une heure par interruption. */
export function minutesPourReprendre(p: { dormies: number; interruptions: number; requis: number }): number {
  return Math.max(60, p.requis - p.dormies + 60 * p.interruptions);
}
