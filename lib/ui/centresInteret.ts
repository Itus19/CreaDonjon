/**
 * V3.2-40 — noyau pur de la liste des centres d'intérêt d'une fiche : ce
 * qu'on montre replié, et la mise à jour d'une jauge (zéro = indifférence,
 * l'entrée disparaît). Les composants ne font que brancher.
 */

import { INTEREST_KEYS, INTERESTS_SHOWN_FIRST, sortByStrength, type InterestEntry, type InterestKey } from "@/src/core/psyche/interests";

/** Le pas d'une jauge : assez fin pour régler, assez gros pour ne pas noter au point près. */
export const PAS_INTERET = 5;

/**
 * Les lignes à afficher. Replié : les cinq plus marqués. Déplié : toute la
 * liste, les marqués d'abord, puis les indifférents dans l'ordre commun.
 * `exclure` retire une entrée (la sexualité quand elle n'a pas lieu d'être).
 */
export function lignesAffichees(entries: readonly InterestEntry[], deplie: boolean, exclure: readonly InterestKey[] = []): InterestEntry[] {
  const garde = entries.filter((e) => !exclure.includes(e.key));
  const marques = sortByStrength(garde);
  if (!deplie) return marques.slice(0, INTERESTS_SHOWN_FIRST);
  const presents = new Set(garde.map((e) => e.key));
  const indifferents = INTEREST_KEYS.filter((k) => !presents.has(k) && !exclure.includes(k)).map((key) => ({ key, value: 0 }));
  return [...marques, ...indifferents];
}

/** Combien de lignes restent cachées quand la liste est repliée. */
export function resteReplie(entries: readonly InterestEntry[], exclure: readonly InterestKey[] = []): number {
  return INTEREST_KEYS.filter((k) => !exclure.includes(k)).length - Math.min(INTERESTS_SHOWN_FIRST, entries.filter((e) => !exclure.includes(e.key)).length);
}

/**
 * Pose la valeur VÉCUE d'un intérêt. Zéro le retire. La valeur montrée et la
 * posture sont laissées au serveur, qui les recalcule à l'enregistrement.
 */
export function poserInteret(entries: readonly InterestEntry[], key: InterestKey, value: number): InterestEntry[] {
  const borne = Math.max(-100, Math.min(100, Math.round(value)));
  const sans = entries.filter((e) => e.key !== key);
  if (borne === 0) return sans;
  const avant = entries.find((e) => e.key === key);
  const suivant: InterestEntry = { ...(avant ?? {}), key, value: borne };
  return avant ? entries.map((e) => (e.key === key ? suivant : e)) : [...sans, suivant];
}
