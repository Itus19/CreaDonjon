import { z } from "zod";
import { BIOMES } from "../biomes";
import { CELL_WATER, COORD_SCALE, type MapGeometryBlockData } from "../../schemas/blocks/mapGeometry";
import type { AbstractWorld } from "../world";
import { pluieDAzgaar, temperatureDAzgaar, ventsDAzgaar } from "../climatDeLaCarte";
import { exposantDeHauteur, kmParUniteDeCarte } from "./import";

/**
 * V3.2-141 (ADR 0133) — la géométrie d'une carte Azgaar, pour la dessiner
 * (V3.2-142) : cellules, sommets, rivières, routes, côtes et position des
 * villes. Pur, comme la lecture du monde abstrait (`import.ts`) : il tourne
 * dans le navigateur à l'import.
 *
 * Lit à part ce dont il a besoin : une carte qui n'a pas ces champs reste
 * importable, elle n'aura simplement pas de carte dessinée (`null`).
 */

const zPoint = z.tuple([z.number(), z.number()]);

const zGeometryInput = z.object({
  info: z.object({ width: z.number().positive(), height: z.number().positive() }),
  settings: z.object({ distanceScale: z.number().positive(), distanceUnit: z.string().optional(), heightExponent: z.unknown().optional(), options: z.unknown().optional() }),
  // V5-9 : le climat de la carte. Une forme inconnue se lit comme absente, la carte se dessine quand même.
  mapCoordinates: z.object({ latN: z.number().min(-90).max(90), latT: z.number().min(0).max(180) }).optional().catch(undefined),
  grid: z.object({ cells: z.array(z.object({ temp: z.number(), prec: z.number().min(0) })) }).optional().catch(undefined),
  pack: z.object({
    cells: z
      .array(
        z.object({
          v: z.array(z.number().int().min(0)).min(3),
          p: zPoint,
          h: z.number().int().min(0).max(100),
          biome: z.number().int().min(0),
          state: z.number().int().min(0),
          f: z.number().int().min(0),
          g: z.number().int().min(0).optional().catch(undefined),
        })
      )
      .min(1),
    vertices: z.array(z.object({ p: zPoint })).min(3),
    features: z.array(z.union([z.literal(0), z.object({ type: z.string(), land: z.boolean(), vertices: z.array(z.number().int().min(0)).default([]) })])),
    rivers: z.array(z.object({ cells: z.array(z.number().int()), discharge: z.number().min(0) })).default([]),
    routes: z.array(z.object({ group: z.string(), points: z.array(z.tuple([z.number(), z.number()]).rest(z.unknown())) })).default([]),
    burgs: z.array(z.union([z.literal(0), z.object({ i: z.number().int(), x: z.number(), y: z.number() })])),
  }),
});

const ROUTE_KIND: Record<string, MapGeometryBlockData["routes"][number]["kind"]> = { roads: "road", trails: "trail", searoutes: "sea" };

const q = (n: number) => Math.round(n * COORD_SCALE);

/** La largeur d'une rivière, en unités de la carte : un filet à la source, quelques unités pour un fleuve. */
function riverWidth(discharge: number): number {
  return Math.round(Math.min(3, 0.3 + Math.sqrt(discharge) / 12) * 10) / 10;
}

const zVents = z.object({ map: z.object({ climate: z.object({ winds: z.unknown() }) }) });

/**
 * V5-9 — la température et la pluie de chaque cellule, prises à la cellule de
 * grille dont elle vient. Tout ou rien : une carte à trous garderait des
 * colonnes de longueurs différentes.
 */
function climatDesCellules(input: z.infer<typeof zGeometryInput>): { temp: number[]; prec: number[] } | null {
  const temp: number[] = [];
  const prec: number[] = [];
  for (const c of input.pack.cells) {
    const g = c.g === undefined ? undefined : input.grid?.cells[c.g];
    if (!g) return null;
    temp.push(Math.round(temperatureDAzgaar(g.temp)));
    prec.push(pluieDAzgaar(g.prec));
  }
  return { temp, prec };
}

/** `villes` : celles à placer, quand l'histoire en a fondé que la carte ne connaît pas (V4-266, `h-<cellule>`) ; les cellules gardent les États de `world`. */
export function azgaarToMapGeometry(json: unknown, world: AbstractWorld, villes: ReadonlyArray<{ id: string }> = world.sites): MapGeometryBlockData | null {
  const parsed = zGeometryInput.safeParse(json);
  if (!parsed.success) return null;
  const { info, settings, pack } = parsed.data;

  const vertexCount = pack.vertices.length;
  const cellCount = pack.cells.length;
  if (pack.cells.some((c) => c.v.some((v) => v >= vertexCount))) return null;

  const stateIds = new Set(world.states.map((s) => s.id));
  const feature = (f: number) => pack.features[f] || null;

  const cells: MapGeometryBlockData["cells"] = { center: [], vertices: [], height: [], biome: [], state: [], water: [] };
  for (const c of pack.cells) {
    cells.center.push(q(c.p[0]), q(c.p[1]));
    cells.vertices.push(c.v);
    cells.height.push(c.h);
    cells.biome.push(c.biome < BIOMES.length ? c.biome : 0);
    const state = `s-${c.state}`;
    cells.state.push(c.state !== 0 && stateIds.has(state) ? state : null);
    const f = feature(c.f);
    cells.water.push(f?.type === "lake" ? CELL_WATER.lake : f && !f.land ? CELL_WATER.sea : f ? CELL_WATER.land : c.h < 20 ? CELL_WATER.sea : CELL_WATER.land);
  }

  // Azgaar finit une rivière qui sort de la carte par une cellule -1.
  const rivers = pack.rivers
    .map((r) => ({ cells: r.cells.filter((c) => c >= 0 && c < cellCount), width: riverWidth(r.discharge) }))
    .filter((r) => r.cells.length >= 2);

  const routes = pack.routes.flatMap((r) => {
    const kind = ROUTE_KIND[r.group];
    if (!kind || r.points.length < 2) return [];
    return [{ kind, points: r.points.flatMap((p) => [q(p[0]), q(p[1])]) }];
  });

  const coasts = pack.features.flatMap((f): MapGeometryBlockData["coasts"] => {
    if (f === 0 || f.vertices.length < 3 || f.vertices.some((v) => v >= vertexCount)) return [];
    if (f.type === "lake") return [{ kind: "lake", vertices: f.vertices }];
    return f.land ? [{ kind: "land", vertices: f.vertices }] : [];
  });

  const burgs = new Map<string, { x: number; y: number }>(pack.burgs.flatMap((b) => (b === 0 ? [] : [[`b-${b.i}`, b] as const])));
  const positionDe = (id: string): { x: number; y: number } | undefined => {
    const cellule = id.startsWith("h-") ? pack.cells[Number(id.slice(2))] : undefined;
    return burgs.get(id) ?? (cellule && { x: cellule.p[0], y: cellule.p[1] });
  };
  const sites = villes.flatMap((s) => {
    const b = positionDe(s.id);
    return b ? [{ id: s.id, x: q(b.x), y: q(b.y) }] : [];
  });

  const climat = climatDesCellules(parsed.data);
  const vents = ventsDAzgaar(zVents.safeParse(settings.options).data?.map.climate.winds);

  return {
    __v: 1,
    width: info.width,
    height: info.height,
    kmPerUnit: kmParUniteDeCarte(settings),
    vertices: pack.vertices.flatMap((v) => [q(v.p[0]), q(v.p[1])]),
    cells: { ...cells, ...climat },
    ...(climat ? { climate: { ...parsed.data.mapCoordinates, heightExponent: exposantDeHauteur(settings.heightExponent), ...(vents ? { winds: vents } : {}) } } : {}),
    rivers,
    routes,
    coasts,
    sites,
  };
}
