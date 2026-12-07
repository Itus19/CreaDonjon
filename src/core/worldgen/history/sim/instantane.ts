import { z } from "zod";
import type { WorldSimState } from "./etat";

/**
 * V3.2-196 (spec §8, §12.2, lignes directrices) — l'instantané de l'état de
 * la simulation, gardé avec le monde pour que l'histoire continue après le
 * présent (`avancerDUnAn`). Il sérialise `WorldSimState` tel quel, en JSON,
 * avec trois allègements :
 * - les nombres non entiers gardent trois chiffres utiles (trois décimales
 *   sous 1) ; les entiers (années, compteurs) restent exacts ;
 * - les mémoires qui ne servent qu'au récit d'avant le présent, et que le
 *   résumé garde déjà (V3.2-193), repartent courtes : fléaux de chaque ville
 *   vidés, maîtres et capitales réduits au dernier, villes au sommet d'un
 *   royaume disparu oubliées, série du climat réduite au dernier siècle ;
 * - la table des périodes de guerre (`Map`) devient une liste de paires.
 *
 * Après relecture, l'année suivante est déterministe : même instantané, même
 * année. L'arrondi fait que l'instantané ne redonne pas au bit près l'état
 * d'avant l'écriture ; il redonne exactement celui qu'on a écrit.
 */

/** Le siècle du climat que l'instantané garde : l'évolution d'un siècle (`presentClimate`) le lit. */
const SERIE_GARDEE = 101;

export const zSimSnapshot = z.object({
  __v: z.literal(1),
  /** La dernière année simulée : l'année suivante est `derniereAnnee + 1` (une seule fois, V3.2-196). */
  derniereAnnee: z.number().int(),
  etat: z
    .object({
      year: z.number().int(),
      startYear: z.number().int(),
      presentYear: z.number().int(),
      sites: z.array(z.unknown()),
      states: z.array(z.unknown()),
      busy: z.array(z.tuple([z.string(), z.array(z.tuple([z.number(), z.number()]))])),
      climat: z.record(z.string(), z.unknown()),
      recoltes: z.record(z.string(), z.unknown()),
      catastrophes: z.record(z.string(), z.unknown()),
      population: z.record(z.string(), z.unknown()),
      economie: z.record(z.string(), z.unknown()),
      politique: z.record(z.string(), z.unknown()),
      guerres: z.record(z.string(), z.unknown()),
      fleaux: z.array(z.array(z.unknown())),
    })
    .strict(),
});
export type SimSnapshot = z.infer<typeof zSimSnapshot>;

/** Trois chiffres utiles, ou trois décimales sous 1 ; un entier ne bouge pas. */
export function arrondi3(v: number): number {
  if (Number.isInteger(v) || !Number.isFinite(v)) return v;
  if (Math.abs(v) < 1) return Math.round(v * 1000) / 1000 || 0;
  return Number(v.toPrecision(3));
}

function arrondirTout(v: unknown): unknown {
  if (typeof v === "number") return arrondi3(v);
  if (Array.isArray(v)) return v.map(arrondirTout);
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, arrondirTout(x)]));
  return v;
}

/** L'instantané d'un état (qui n'est pas modifié). */
export function versInstantane(state: WorldSimState): SimSnapshot {
  const allege = {
    ...state,
    busy: [...state.busy.entries()],
    climat: { ...state.climat, series: state.climat.series.slice(-SERIE_GARDEE) },
    politique: { ...state.politique, maitres: state.politique.maitres.map((m) => m.slice(-1)) },
    states: state.states.map((s) => ({ ...s, capitales: s.capitales.slice(-1), etendueMaxVilles: s.mort !== null ? [] : s.etendueMaxVilles })),
    fleaux: state.fleaux.map(() => []),
  };
  return zSimSnapshot.parse({ __v: 1, derniereAnnee: state.year - 1, etat: arrondirTout(allege) });
}

/**
 * L'état relu d'un instantané. La forme de chaque couche n'est vérifiée qu'au
 * premier niveau : l'instantané n'est écrit que par `versInstantane`, dans un
 * bloc réservé au MJ, jamais par l'IA ni par une saisie.
 */
export function depuisInstantane(snapshot: SimSnapshot): WorldSimState {
  const copie = structuredClone(zSimSnapshot.parse(snapshot).etat);
  return { ...copie, busy: new Map(copie.busy) } as unknown as WorldSimState;
}
