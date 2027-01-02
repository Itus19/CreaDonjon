import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import { deNom } from "../plume/accord";
import { altitudeDeLaHauteur, celluleDe, pointsDuLien, type LienSurLaCarte } from "../worldgen/climatDeLaCarte";
import { nomDeLHabitat } from "../worldgen/contree/noms";
import type { Langue } from "../worldgen/langue";
import type { Ouvrage, TronconDeVoyage } from "./etat";

/**
 * V5-18 (specs/histoire-du-monde.md §35.7) — les points de passage d'un chemin :
 * le col, le gué, le pont. Ils se lisent du tracé, jamais de la base ; leur
 * identité vient de leur cellule, donc deux chemins qui passent le même col
 * passent le même lieu (ADR 0222, point 4). Fonctions pures.
 */

/** Un col : au-dessus de cette altitude (le seuil où la neige ferme, V5-15), et d'autant plus haut que ses deux bouts. */
const COL_M = 1_200;
const COL_AU_DESSUS_M = 300;
/** Au plus tant de passages de rivière par tronçon, comme les gués. */
const PASSAGES_D_EAU_MAX = 8;
/** Une montée de tant de mètres coûte un kilomètre : ce qui dit laquelle des deux villes est la plus proche du col. */
const METRES_PAR_KM = 120;

type Geometrie = Parameters<typeof pointsDuLien>[0] & Pick<MapGeometryBlockData, "rivers">;

/** Les passages d'un lien, du départ à l'arrivée. Aucun en mer, ni sur une carte sans relief gardé. */
export function ouvragesDuLien(geo: Geometrie, lien: LienSurLaCarte): Ouvrage[] {
  if (lien.kind === "sea" || !geo.climate) return [];
  const points = pointsDuLien(geo, lien);
  if (!points) return [];
  const exposant = geo.climate.heightExponent;
  const cellules = points.map(({ point }) => celluleDe(geo, point));
  const haut = cellules.map((c) => altitudeDeLaHauteur(geo.cells.height[c]!, exposant));
  const fin = points.length - 1;
  /** L'effort depuis chaque bout : la distance, et ce qu'il faut monter ou descendre. */
  const montee = [0];
  for (let k = 1; k <= fin; k++) montee.push(montee[k - 1]! + points[k]!.km - points[k - 1]!.km + Math.abs(haut[k]! - haut[k - 1]!) / METRES_PAR_KM);
  const faire = (genre: Ouvrage["genre"], k: number): Ouvrage => ({ id: `passage:${genre === "col" ? "col" : "eau"}:${cellules[k]}`, genre, km: points[k]!.km, siteId: montee[k]! <= montee[fin]! / 2 ? lien.from : lien.to });

  const out: Ouvrage[] = [];
  const sommet = haut.reduce((m, h, k) => (h > haut[m]! ? k : m), 0);
  if (haut[sommet]! >= COL_M && haut[sommet]! - Math.max(haut[0]!, haut[fin]!) >= COL_AU_DESSUS_M) out.push(faire("col", sommet));

  // Où l'on entre dans les cellules d'une rivière, une fois par rivière : au bord de laquelle on n'habite pas.
  const rivieres = new Map<number, number[]>();
  geo.rivers.forEach((r, k) => r.cells.forEach((c) => rivieres.set(c, [...(rivieres.get(c) ?? []), k])));
  const ici = cellules.map((c) => rivieres.get(c) ?? []);
  const vues = new Set<number>([...ici[0]!, ...ici[fin]!]);
  const prises = new Set<number>();
  ici.forEach((l, k) => {
    const neuves = l.filter((r) => !vues.has(r));
    for (const r of neuves) vues.add(r);
    if (neuves.length === 0 || prises.has(cellules[k]!) || prises.size >= PASSAGES_D_EAU_MAX) return;
    prises.add(cellules[k]!);
    out.push(faire(lien.kind === "road" ? "pont" : "gue", k));
  });
  return out.sort((a, b) => a.km - b.km);
}

const GENRE_FR = { col: "Col", gue: "Gué", pont: "Pont" } as const;
/** « Pont d'Arvel » : le nom vient de son endroit, dans la langue de sa ville ; un gué qui devient un pont garde le sien. */
export const nomDeLOuvrage = (graine: number, o: Pick<Ouvrage, "id" | "genre">, langue: Langue | undefined): string => `${GENRE_FR[o.genre]} ${deNom(nomDeLHabitat(graine, o, langue))}`;

/** La cellule où il se tient, lue de son identifiant ; `null` si ce n'est pas un passage. */
export const celluleDeLOuvrage = (id: string): number | null => {
  const m = /^passage:(?:col|eau):(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
};

/** Ceux qu'on passe en marchant de `de` à `a`, en km du tronçon. */
export const ouvragesPasses = (t: Pick<TronconDeVoyage, "ouvrages">, de: number, a: number): Ouvrage[] => (t.ouvrages ?? []).filter((o) => o.km > de && o.km <= a);
