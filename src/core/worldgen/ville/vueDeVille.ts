import type { OccupantPlaceType } from "../occupants";
import { espacesDesRues, rueDevant, type BatimentDuPlan, type BesoinDUnLieu } from "./lieuxDuPlan";
import type { PlanPoint, TownPlan, TownWall } from "./planDeVille";

/**
 * V3.2-132 — le plan de ville tel que le connaît la personne qui joue
 * (brouillard de guerre, ADR 0117). Filtré ici, avant l'envoi (règle absolue
 * 5) : un bâtiment non découvert ne quitte jamais le serveur, ni sa forme ni
 * son nom, et les bâtiments anonymes ne partent pas du tout.
 *
 * Ce qui se voit dès qu'on est dans la ville : la muraille, ses tours et ses
 * portes, la place, la mer, le fleuve, ses ponts et ses quais (V5-13). Les rues : seulement les tronçons devant un
 * bâtiment connu, et ceux que le personnage a parcourus (V3.2-163). Les bâtiments : ceux des lieux découverts, et celui où l'on est.
 */

export interface LieuDeVille {
  readonly id: string;
  readonly name: string;
  readonly type: OccupantPlaceType | null;
  /** V4-326 : la foi que dit la page d'un lieu de culte. */
  readonly foi?: string;
  /** V5-13 : la surface que demandent ses pièces. */
  readonly besoin?: BesoinDUnLieu;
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
  /** V5-13 : les ponts, d'une rive à l'autre, et les quais. */
  readonly bridges: TownPlan["bridges"];
  readonly quays: TownPlan["quays"];
  /** V5-14 : les murs ajoutés par le MJ ; on les voit comme la muraille. */
  readonly walls?: TownPlan["walls"];
  /** `here` : le tronçon où se tient le personnage (V3.2-163). */
  readonly streets: readonly { readonly id: string; readonly line: readonly PlanPoint[]; readonly here: boolean }[];
  /** V3.2-163 — le personnage se tient sur la place. */
  readonly plazaHere: boolean;
  readonly buildings: readonly BatimentConnu[];
  /** V5-14 : pour le MJ seul, les bâtiments sans lieu, qu'il peut raser ou donner à un lieu. */
  readonly others?: readonly (readonly PlanPoint[])[];
}

/** V5-14 — le plan entier, pour le MJ qui le retouche : tous les lieux, toutes les rues, tous les bâtiments. */
export function vueDeVilleEntiere(p: { plan: TownPlan; lieux: readonly LieuDeVille[]; batiments: ReadonlyMap<string, BatimentDuPlan> }): VueDeVille {
  const rues = espacesDesRues(p.plan).filter((e) => e.template === "rue");
  const vue = vueDeVilleConnue({ ...p, decouverts: new Set(p.lieux.map((l) => l.id)), ici: null, parcourus: rues.map((e) => e.id), rueIci: null });
  const pris = new Set([...p.batiments.values()].map((b) => `${b.ward}:${b.building}`));
  return { ...vue, others: p.plan.wards.flatMap((w, ward) => w.buildings.filter((forme, building) => forme.length > 2 && !pris.has(`${ward}:${building}`))) };
}

export function vueDeVilleConnue(params: {
  plan: TownPlan;
  lieux: readonly LieuDeVille[];
  batiments: ReadonlyMap<string, BatimentDuPlan>;
  decouverts: ReadonlySet<string>;
  /** Le lieu de la scène, s'il est l'un des lieux de la ville. */
  ici: string | null;
  /** V3.2-163 — les tronçons que le personnage a parcourus dans cette ville. */
  parcourus: readonly string[];
  /** V3.2-163 — le tronçon (ou `place`) où il se tient, quand il est dans la rue. */
  rueIci: string | null;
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
  const parcourus = new Set(params.parcourus);
  for (const e of espaces) if (parcourus.has(e.id)) rues.set(e.id, e.line);
  return {
    radius: plan.radius,
    wall: plan.wall,
    citadel: plan.citadel,
    plaza: plan.plaza,
    water: plan.water,
    bridges: plan.bridges,
    quays: plan.quays,
    ...(plan.walls ? { walls: plan.walls } : {}),
    streets: [...rues].map(([id, line]) => ({ id, line, here: id === params.rueIci })),
    plazaHere: params.rueIci === "place" && plan.plaza !== null,
    buildings,
  };
}
