import type { AbstractWorld, WorldLink } from "./world";

/** À part de `world.ts`, qui charge tous les réglages : ce que lisent les règles de la nature ne doit pas l'attendre. */

/** V5-18 — tous les chemins que le relief permet, tracés ou non : le voisinage des villes, qui ne change jamais. Ailleurs, les liens de la carte. */
export const liensPossibles = (world: Pick<AbstractWorld, "links" | "possibleLinks">): WorldLink[] => (world.possibleLinks ? [...world.links, ...world.possibleLinks] : world.links);
/** V5-18 — dans ce monde, les routes naissent de l'histoire : la terre décide, et chaque lien sait son effort. */
export const routesLibres = (world: Pick<AbstractWorld, "links" | "possibleLinks" | "terreLibre">): boolean => world.terreLibre === true && liensPossibles(world).some((l) => l.effortKm !== undefined);
