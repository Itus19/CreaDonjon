import { NB_AXES } from "../moeurs";
import type { WorldSimState } from "./sim/etat";

/**
 * V4-362 — les mœurs de chaque ville, relevées de loin en loin pendant que
 * l'histoire se simule : au présent, on ne sait plus ce qu'une ville tenait il
 * y a quatre siècles. Une lecture seule, hors de l'instantané. Module PUR.
 */

/** Les mœurs glissent lentement : un relevé tous les vingt ans suffit. */
const PAS = 20;

export function releverLesMoeurs() {
  const releves: { annee: number; villes: Float32Array }[] = [];
  return {
    noter(state: WorldSimState, annee: number): void {
      const derniere = releves.at(-1)?.annee;
      if (state.moeurs && (derniere === undefined || annee - derniere >= PAS)) releves.push({ annee, villes: Float32Array.from(state.moeurs.villes) });
    },
    /** Les mœurs d'une ville (−1 à 1) au dernier relevé d'avant cette année ; neutres sans relevé ou sans ville. */
    moeursDe(siteIds: readonly string[]) {
      const rang = new Map(siteIds.map((id, i) => [id, i]));
      return (siteId: string | null, annee: number): number[] => {
        const i = siteId === null ? undefined : rang.get(siteId);
        const r = releves.findLast((x) => x.annee <= annee) ?? releves[0];
        return i === undefined || !r ? new Array<number>(NB_AXES).fill(0) : Array.from(r.villes.subarray(i * NB_AXES, (i + 1) * NB_AXES));
      };
    },
  };
}
