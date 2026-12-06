import type { SettlementTownFeatures } from "../../schemas/blocks/settlement";
import { deriveSeed } from "../seed";
import { Model } from "./modele";
import type { CurtainWall } from "./murailles";
import type { Pt } from "./point";
import { Castle, type WardKind } from "./quartiers";

/**
 * V3.2-130 — le plan d'une ville tiré depuis sa page du wiki (bloc
 * `settlement`), par le modèle porté de TownGeneratorOS (ADR 0132). Pur et
 * déterministe ; rien n'est stocké : la même ville rend toujours le même plan.
 * Ce fichier est de CreaDonjon, pas un portage.
 */

export interface PlanPoint {
  readonly x: number;
  readonly y: number;
}

export interface TownWard {
  readonly kind: WardKind;
  readonly shape: readonly PlanPoint[];
  readonly withinCity: boolean;
  readonly withinWalls: boolean;
  /** Les empreintes des bâtiments (ou la fontaine du marché, les allées d'un parc). */
  readonly buildings: readonly (readonly PlanPoint[])[];
}

export interface TownWall {
  readonly shape: readonly PlanPoint[];
  readonly towers: readonly PlanPoint[];
  readonly gates: readonly PlanPoint[];
}

/** Le plan, en mètres, centré sur la ville. Aucune référence au modèle : une donnée simple. */
export interface TownPlan {
  readonly seed: number;
  readonly patchCount: number;
  readonly wards: readonly TownWard[];
  readonly wall: TownWall | null;
  readonly citadel: TownWall | null;
  readonly plaza: readonly PlanPoint[] | null;
  /** Rues et routes réunies, sans segment en double. */
  readonly streets: readonly (readonly PlanPoint[])[];
  readonly water: readonly (readonly PlanPoint[])[];
  /** Le sommet de la ville le plus éloigné du centre. */
  readonly radius: number;
}

/** Ce que le plan lit du bloc `settlement`. */
export interface TownPlanInput {
  readonly seed: number;
  readonly population: number;
  readonly townFeatures?: SettlementTownFeatures;
}

/**
 * Le nombre de parcelles intérieures, d'après la population. Les paliers sont
 * ceux de TownGeneratorOS (6 bourg, 10 grand bourg, 15 petite ville, 24 grande
 * ville, 40 métropole) ; une parcelle compte alors quelques centaines d'âmes.
 */
export function patchCountFor(population: number): number {
  if (population < 1_000) return 6;
  if (population < 3_000) return 10;
  if (population < 8_000) return 15;
  if (population < 20_000) return 24;
  return 40;
}

/**
 * Mètres par unité du modèle. L'étude supposait une unité d'environ un mètre ;
 * mesuré, le bâtiment médian fait 10 unités carrées, une cabane de 3 m sur 3.
 * À 2,5 m l'unité, il fait 60 m² (une maison de ville), un bourg de 450 âmes a
 * 130 m de large et une ville de 5 000, 400 m.
 */
export const METRES_PER_UNIT = 2.5;

const round = (v: number): number => Math.round(v * 10) / 10;
const point = (p: Pt): PlanPoint => ({ x: round(p.x * METRES_PER_UNIT), y: round(p.y * METRES_PER_UNIT) });
const line = (ps: readonly Pt[]): PlanPoint[] => ps.map(point);

function wallOf(w: CurtainWall | null): TownWall | null {
  return w === null ? null : { shape: line(w.shape), towers: line(w.towers), gates: line(w.gates) };
}

export function planDeVille(input: TownPlanInput): TownPlan {
  const f = input.townFeatures ?? {};
  const seed = deriveSeed(input.seed, "ville");
  const patchCount = patchCountFor(input.population);
  // La côte d'un port : Azgaar ne dit pas de quel côté est la mer ici, on la tire de la graine.
  const coastAngle = f.port === true ? (deriveSeed(input.seed, "ville", "cote") / 0x100000000) * 2 * Math.PI : undefined;
  const model = new Model({
    nPatches: patchCount,
    seed,
    ...(f.walls !== undefined ? { walls: f.walls } : {}),
    ...(f.citadel !== undefined ? { citadel: f.citadel } : {}),
    ...(f.plaza !== undefined ? { plaza: f.plaza } : {}),
    ...(f.temple !== undefined ? { temple: f.temple } : {}),
    ...(f.shanty !== undefined ? { shanty: f.shanty } : {}),
    ...(coastAngle !== undefined ? { coastAngle } : {}),
  });

  const castle = model.citadel?.ward instanceof Castle ? model.citadel.ward : null;
  return {
    seed,
    patchCount,
    wards: model.patches.map((p) => ({
      kind: p.ward!.kind,
      shape: line(p.shape),
      withinCity: p.withinCity,
      withinWalls: p.withinWalls,
      buildings: p.ward!.geometry.map(line),
    })),
    wall: wallOf(model.wall),
    citadel: castle === null ? null : wallOf(castle.wall),
    plaza: model.plaza === null ? null : line(model.plaza.shape),
    streets: model.arteries.map(line),
    water: model.waterbody.map((p) => line(p.shape)),
    radius: round(model.cityRadius * METRES_PER_UNIT),
  };
}
