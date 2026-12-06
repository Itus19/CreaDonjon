import type { OccupantPlaceType } from "../occupants";
import { espacesDesRues, rueDevant, type BatimentDuPlan } from "./lieuxDuPlan";
import type { PlanPoint, TownPlan, TownWall } from "./planDeVille";

/**
 * V3.2-132 — le plan de ville tel que le connaît la personne qui joue
 * (brouillard de guerre, ADR 0117). Filtré ici, avant l'envoi (règle absolue
 * 5) : un bâtiment non découvert ne quitte jamais le serveur, ni sa forme ni
 * son nom, et les bâtiments anonymes ne partent pas du tout.
 *
 * Ce qui se voit dès qu'on est dans la ville : la muraille, ses tours et ses
 * portes, la place, la mer. Les rues : seulement les tronçons devant un
 * bâtiment connu. Les bâtiments : ceux des lieux découverts, et celui où l'on est.
 */

export interface LieuDeVille {
  readonly id: string;
  readonly name: string;
  readonly type: OccupantPlaceType | null;
}

export interface BatimentConnu {
  readonly placeId: string;
  readonly name: string;
  readonly shape: readonly PlanPoint[];
  readonly here: boolean;
}

export interface VueDeVille {
  readonly radius: number;
  readonly wall: TownWall | null;
  readonly citadel: TownWall | null;
  readonly plaza: readonly PlanPoint[] | null;
  readonly water: readonly (readonly PlanPoint[])[];
  readonly streets: readonly { readonly id: string; readonly line: readonly PlanPoint[] }[];
  readonly buildings: readonly BatimentConnu[];
}

export function vueDeVilleConnue(params: {
  plan: TownPlan;
  lieux: readonly LieuDeVille[];
  batiments: ReadonlyMap<string, BatimentDuPlan>;
  decouverts: ReadonlySet<string>;
  /** Le lieu de la scène, s'il est l'un des lieux de la ville. */
  ici: string | null;
}): VueDeVille {
  const { plan, batiments } = params;
  const espaces = espacesDesRues(plan).filter((e) => e.template === "rue");
  const buildings: BatimentConnu[] = [];
  const rues = new Map<string, readonly PlanPoint[]>();
  for (const lieu of params.lieux) {
    const here = lieu.id === params.ici;
    if (!here && !params.decouverts.has(lieu.id)) continue;
    const b = batiments.get(lieu.id);
    if (!b) continue;
    buildings.push({ placeId: lieu.id, name: lieu.name, shape: plan.wards[b.ward]!.buildings[b.building]!, here });
    if (espaces.length > 0) {
      const rue = rueDevant(plan, espaces, b);
      rues.set(rue.id, rue.line);
    }
  }
  return {
    radius: plan.radius,
    wall: plan.wall,
    citadel: plan.citadel,
    plaza: plan.plaza,
    water: plan.water,
    streets: [...rues].map(([id, line]) => ({ id, line })),
    buildings,
  };
}
