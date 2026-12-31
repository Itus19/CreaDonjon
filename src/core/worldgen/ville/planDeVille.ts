import type { SettlementBlockData, SettlementTownFeatures } from "../../schemas/blocks/settlement";
import { deriveSeed } from "../seed";
import { Model } from "./modele";
import type { CurtainWall } from "./murailles";
import { Pt } from "./point";
import { quartiersVoulus, type MarquesDuQuartier } from "./programme";
import { Castle, type WardKind } from "./quartiers";
import { LARGEUR_DU_QUAI, toucheLaLigne, tracerLeFleuve } from "./riviere";
import { vecteurDe, type SiteDeVille } from "./site";
import { AMES_D_UN_VILLAGE, planDuVillage } from "./village";

/**
 * La version du tirage (ADR 0222, point 8). 2 (V5-13) : une ville qui a son
 * site suit la carte et sa société. Une ville sans site garde le tirage 1, au
 * bâtiment près : rien d'un monde déjà joué ne bouge.
 */
export const TIRAGE_DE_LA_VILLE = 2;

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

export interface TownWard extends MarquesDuQuartier {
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
  /** V5-13 : les ponts, d'une rive à l'autre ; les quais du port et du fleuve. */
  readonly bridges: readonly (readonly [PlanPoint, PlanPoint])[];
  readonly quays: readonly (readonly PlanPoint[])[];
  /** V5-14 : les murs que le MJ a ajoutés, avec leurs portes. Absent : le plan tel que tiré. */
  readonly walls?: readonly { readonly line: readonly PlanPoint[]; readonly gates: readonly PlanPoint[] }[];
}

/** Ce que le plan lit du bloc `settlement`. */
export interface TownPlanInput {
  readonly seed: number;
  readonly population: number;
  readonly townFeatures?: SettlementTownFeatures;
  readonly site?: SiteDeVille;
}
/** V5-13 : ce qu'une ville qui a son site lit en plus de sa société. Absent : une ville ordinaire. */
type SocieteFacultative = Partial<Pick<SettlementBlockData, "zone" | "wealth" | "trades" | "peoples" | "history_present">>;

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

export function planDeVille(input: TownPlanInput & SocieteFacultative): TownPlan {
  const f = input.townFeatures ?? {};
  const { site } = input;
  if (site && input.population < AMES_D_UN_VILLAGE && !f.walls && !f.citadel) return planDuVillage({ ...input, site });
  const seed = deriveSeed(input.seed, "ville");
  const patchCount = patchCountFor(input.population);
  // La côte : du côté que dit la carte ; un vieux monde ne le sait pas, on la tire alors de la graine.
  const auPort = f.port === true ? (deriveSeed(input.seed, "ville", "cote") / 0x100000000) * 2 * Math.PI : undefined;
  const mer = site?.sea === undefined ? null : vecteurDe(site.sea);
  const coastAngle = mer ? Math.atan2(mer.y, mer.x) : site ? undefined : auPort;
  const model = new Model({
    nPatches: patchCount,
    seed,
    ...(f.walls !== undefined ? { walls: f.walls } : {}),
    ...(f.citadel !== undefined ? { citadel: f.citadel } : {}),
    ...(f.plaza !== undefined ? { plaza: f.plaza } : {}),
    ...(f.temple !== undefined ? { temple: f.temple } : {}),
    ...(f.shanty !== undefined ? { shanty: f.shanty } : {}),
    ...(coastAngle !== undefined ? { coastAngle } : {}),
    ...(site
      ? {
          voies: site.roads.map((d) => new Pt(vecteurDe(d).x, vecteurDe(d).y)),
          quartiers: (n: number) => quartiersVoulus({ zone: "ville", wealth: "correcte", ...input }, n, site.roads.length),
        }
      : {}),
  });

  const castle = model.citadel?.ward instanceof Castle ? model.citadel.ward : null;
  const plan: TownPlan = {
    seed,
    patchCount,
    wards: model.patches.map((p) => ({
      kind: p.ward!.kind,
      shape: line(p.shape),
      withinCity: p.withinCity,
      withinWalls: p.withinWalls,
      buildings: p.ward!.geometry.map(line),
      ...p.marques,
    })),
    wall: wallOf(model.wall),
    citadel: castle === null ? null : wallOf(castle.wall),
    plaza: model.plaza === null ? null : line(model.plaza.shape),
    streets: model.arteries.map(line),
    water: model.waterbody.map((p) => line(p.shape)),
    radius: round(model.cityRadius * METRES_PER_UNIT),
    bridges: [],
    quays: site ? quaisDuPort(model) : [],
  };
  return site?.river ? avecLeFleuve(plan, input.seed, site.river) : plan;
}

/** Les bords de quartier qui touchent la mer. */
function quaisDuPort(model: Model): PlanPoint[][] {
  const mer = new Set(model.waterbody.flatMap((p) => p.shape));
  return model.patches.flatMap((p) => {
    if (!p.withinCity) return [];
    return p.shape.flatMap((v, k) => {
      const w = p.shape[(k + 1) % p.shape.length]!;
      return mer.has(v) && mer.has(w) ? [line([v, w])] : [];
    });
  });
}

/** Le plan que son fleuve traverse : rien de bâti sur l'eau ni sur le quai, un pont par rue qui passe. */
function avecLeFleuve(plan: TownPlan, seed: number, river: NonNullable<SiteDeVille["river"]>): TownPlan {
  const temples = plan.wards.filter((w) => w.kind === "temple" || w.kind === "castle").map((w) => w.shape);
  const fleuve = tracerLeFleuve({ seed, river, rayon: plan.radius, streets: plan.streets, interdits: [...(plan.plaza ? [plan.plaza] : []), ...temples] });
  const marge = fleuve.largeur / 2 + LARGEUR_DU_QUAI;
  return {
    ...plan,
    wards: plan.wards.map((w) => ({ ...w, buildings: w.buildings.filter((b) => !toucheLaLigne(b, fleuve.axe, marge)) })),
    water: [...plan.water, fleuve.lit],
    bridges: fleuve.ponts,
    quays: [...plan.quays, ...fleuve.quais],
  };
}
