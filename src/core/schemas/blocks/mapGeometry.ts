import { z } from "zod";
import { BIOMES } from "../../worldgen/biomes";

/**
 * V3.2-141 (ADR 0133) — « Géométrie de la carte » : de quoi dessiner la carte
 * du monde, tirée une fois du fichier Azgaar à l'import et posée à côté du
 * bloc `generated_world`, sur la fiche système de la frise, réservée au MJ.
 *
 * La carte se dessine depuis ces données, jamais depuis l'image d'Azgaar :
 * une image ne se filtre pas cellule par cellule selon ce que sait le
 * personnage (V3.2-142).
 *
 * Compacte : les coordonnées sont des entiers, en dixièmes d'unité de la carte
 * (`COORD_SCALE`), et les cellules sont des tableaux parallèles (la cellule n
 * est à l'indice n de chacun). Les côtes sont gardées brutes, comme des
 * boucles de sommets : le lissage se fait au dessin.
 */

/** Les coordonnées sont stockées multipliées par 10 : un dixième d'unité suffit à l'œil. */
export const COORD_SCALE = 10;

/** Ce qu'une cellule a d'eau : la terre, la mer, un lac. */
export const CELL_WATER = { land: 0, sea: 1, lake: 2 } as const;

const zIndex = z.number().int().min(0);
/** Un sommet peut déborder un peu du bord de la carte : la coordonnée peut être négative. */
const zCoord = z.number().int();

export const zMapGeometryBlockData = z
  .object({
    __v: z.literal(1),
    /** La taille de la carte, en unités de la carte (non multipliées). */
    width: z.number().positive(),
    height: z.number().positive(),
    /** Combien de kilomètres fait une unité de la carte. */
    kmPerUnit: z.number().positive(),
    /** Les sommets des cellules, à plat : x0, y0, x1, y1… */
    vertices: z.array(zCoord),
    cells: z.object({
      /** Le centre de chaque cellule, à plat : x0, y0, x1, y1… */
      center: z.array(zCoord),
      /** Les sommets de chaque cellule, dans l'ordre du contour. */
      vertices: z.array(z.array(zIndex).min(3)),
      /** La hauteur d'Azgaar : 0 à 100, la terre commence à 20. */
      height: z.array(z.number().int().min(0).max(100)),
      /** L'indice dans `BIOMES`. */
      biome: z.array(z.number().int().min(0).max(BIOMES.length - 1)),
      /** L'État, par son identifiant du monde abstrait (`s-3`), ou `null`. */
      state: z.array(z.string().min(1).nullable()),
      /** Voir `CELL_WATER`. */
      water: z.array(z.union([z.literal(0), z.literal(1), z.literal(2)])),
    }),
    /** Chaque rivière suit les centres de ses cellules ; `width` grandit avec le débit. */
    rivers: z.array(z.object({ cells: z.array(zIndex).min(2), width: z.number().positive() })),
    routes: z.array(z.object({ kind: z.enum(["road", "trail", "sea"]), points: z.array(zCoord).min(4) })),
    /** Les contours des terres et des lacs, par indices de sommets. */
    coasts: z.array(z.object({ kind: z.enum(["land", "lake"]), vertices: z.array(zIndex).min(3) })),
    /** La position de chaque ville du monde abstrait, par son identifiant (`b-12`). */
    sites: z.array(z.object({ id: z.string().min(1), x: zCoord, y: zCoord })),
  })
  .superRefine((data, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const vertexCount = data.vertices.length / 2;
    if (!Number.isInteger(vertexCount)) issue("Les sommets vont par paires");
    const { cells } = data;
    const cellCount = cells.vertices.length;
    if (cells.center.length !== cellCount * 2) issue("Chaque cellule a un centre");
    for (const column of [cells.height, cells.biome, cells.state, cells.water]) {
      if (column.length !== cellCount) issue("Les colonnes des cellules ont toutes la même longueur");
    }
    if (cells.vertices.some((loop) => loop.some((v) => v >= vertexCount))) issue("Une cellule renvoie à un sommet inconnu");
    if (data.coasts.some((c) => c.vertices.some((v) => v >= vertexCount))) issue("Une côte renvoie à un sommet inconnu");
    if (data.rivers.some((r) => r.cells.some((c) => c >= cellCount))) issue("Une rivière renvoie à une cellule inconnue");
    if (data.routes.some((r) => r.points.length % 2 !== 0)) issue("Les points d'une route vont par paires");
  });
export type MapGeometryBlockData = z.infer<typeof zMapGeometryBlockData>;

/** Valide mais jamais posé à la main (hors palette) : seul l'import d'une carte crée ce bloc. */
export const DEFAULT_MAP_GEOMETRY_BLOCK_DATA: MapGeometryBlockData = {
  __v: 1,
  width: 1,
  height: 1,
  kmPerUnit: 1,
  vertices: [],
  cells: { center: [], vertices: [], height: [], biome: [], state: [], water: [] },
  rivers: [],
  routes: [],
  coasts: [],
  sites: [],
};
