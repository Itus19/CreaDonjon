import type { WorldExport } from "../schemas/worldExport";
import { COORD_SCALE, type MapGeometryBlockData } from "../schemas/blocks/mapGeometry";
import type { Front } from "../weather/front";
import { climatDe, type PointDeCarte, type VentDominant } from "./climatDeLaCarte";

/**
 * V5-15 (specs/meteo.md §13) — où chaque ville se tient sous les fronts du
 * monde : sa position en km, les vents de sa latitude, son versant. Posé une
 * fois, à l'import d'une carte ou à la naissance d'une partie ; la météo n'a
 * donc jamais la géométrie à relire. Fonctions pures.
 */

/** De part et d'autre d'une limite de bandes, les deux vents se mêlent sur tant de degrés : deux villes voisines n'ont jamais des ciels étrangers. */
const DEGRES_DE_MELANGE = 3;

/** Les vents d'une latitude et leur part ; vide si la carte ne les dit pas. */
export function ventsMeles(vents: readonly VentDominant[] | undefined, latitude: number): Front["winds"] {
  const bandes = [...(vents ?? [])].sort((a, b) => Math.abs(a.latitude - latitude) - Math.abs(b.latitude - latitude));
  const [a, b] = bandes;
  if (!a) return [];
  if (!b || a.direction === b.direction) return [{ to: a.direction, share: 1 }];
  // À mi-chemin des deux, la part est d'une moitié ; elle s'éteint au bout du mélange (moins large entre deux bandes serrées).
  const large = Math.min(DEGRES_DE_MELANGE, Math.abs(a.latitude - b.latitude) / 2);
  const deLaLimite = (Math.abs(b.latitude - latitude) - Math.abs(a.latitude - latitude)) / 2;
  const autre = large === 0 ? 0 : Math.max(0, 0.5 - deLaLimite / (2 * large));
  const part = Math.round(autre * 100) / 100;
  return part === 0 ? [{ to: a.direction, share: 1 }] : [{ to: a.direction, share: 1 - part }, { to: b.direction, share: part }];
}

/** Jusqu'où une chaîne fait de l'ombre à la pluie, et jusqu'où l'air sent la pente qui vient. */
const OMBRE_KM = [25, 50, 75, 100, 125, 150] as const;
const MONTEE_KM = [25, 50] as const;
/** Une chaîne compte à partir de tant de mètres au-dessus du lieu ; tant de plus, et l'effet est entier. */
const SEUIL_M = 400;
const PLEIN_M = 1_200;

type Geometrie = Pick<MapGeometryBlockData, "width" | "height" | "kmPerUnit" | "cells" | "climate">;

/** Le versant d'un point : ce qui se dresse dans le vent assèche, ce qui se dresse derrière fait monter l'air et pleuvoir. */
export function versantDe(geo: Geometrie, p: PointDeCarte, versOu: number): number {
  const ici = climatDe(geo, p)?.climat.elevation_m ?? 0;
  const angle = (versOu * Math.PI) / 180;
  const parKm = COORD_SCALE / geo.kmPerUnit;
  const plusHaut = (kms: readonly number[], sens: 1 | -1) =>
    Math.max(
      ...kms.map((km) => {
        const q = { x: p.x + Math.sin(angle) * km * parKm * sens, y: p.y - Math.cos(angle) * km * parKm * sens };
        // Hors de la carte, on ne sait rien : rien ne fait d'ombre.
        if (q.x < 0 || q.y < 0 || q.x > geo.width * COORD_SCALE || q.y > geo.height * COORD_SCALE) return 0;
        return climatDe(geo, q)?.climat.elevation_m ?? 0;
      })
    );
  const effet = (haut: number) => Math.min(1, Math.max(0, (haut - ici - SEUIL_M) / PLEIN_M));
  const ombre = effet(plusHaut(OMBRE_KM, -1));
  return Math.round((ombre > 0 ? -ombre : effet(plusHaut(MONTEE_KM, 1))) * 100) / 100;
}

/** Le repère d'un point sous les fronts ; `null` si la carte ne dit pas ses vents ou sa latitude. */
export function frontDuPoint(geo: Geometrie, p: PointDeCarte, seed: number): Front | null {
  const ici = climatDe(geo, p);
  if (!ici || ici.climat.latitude === undefined) return null;
  const winds = ventsMeles(geo.climate?.winds, ici.climat.latitude);
  if (winds.length === 0) return null;
  const km = (n: number) => Math.round((n / COORD_SCALE) * geo.kmPerUnit);
  return { x: km(p.x), y: km(p.y), winds, slope: versantDe(geo, p, winds[0]!.to), seed };
}

/** Le repère de chaque ville que la carte place. */
export function frontsDesVilles(geo: MapGeometryBlockData, seed: number): Map<string, Front> {
  return new Map(
    geo.sites.flatMap((s) => {
      const front = frontDuPoint(geo, s, seed);
      return front ? [[s.id, front] as const] : [];
    })
  );
}

type AvecClimat = { climate?: { front?: Front } & Record<string, unknown> };
const sousSonFront = <T extends AvecClimat>(ville: T, front: Front | undefined): T => (front ? { ...ville, climate: { ...ville.climate, front } } : ville);

/**
 * Une partie qui naît d'une carte importée avant ce ticket reçoit ses fronts,
 * si la carte dit ses vents (V5-9) : ses villes dans la carte, et leurs pages.
 * Le monde source, lui, ne change pas.
 */
export function avecLesFronts(monde: WorldExport): WorldExport {
  const geo = monde.blocks.find((b) => b.blockType === "map_geometry")?.data as MapGeometryBlockData | undefined;
  const carte = monde.blocks.find((b) => b.blockType === "generated_world")?.data as { world?: { seed?: number; sites?: { id: string; settlement: AvecClimat }[] } } | undefined;
  if (!geo?.climate?.winds || typeof carte?.world?.seed !== "number" || !carte.world.sites) return monde;
  const fronts = frontsDesVilles(geo, carte.world.seed);
  if (fronts.size === 0) return monde;
  return {
    ...monde,
    blocks: monde.blocks.map((b) => {
      if (b.blockType === "generated_world") {
        const data = b.data as { world: { sites: { id: string; settlement: AvecClimat }[] } };
        return { ...b, data: { ...data, world: { ...data.world, sites: data.world.sites.map((s) => ({ ...s, settlement: sousSonFront(s.settlement, fronts.get(s.id)) })) } } };
      }
      if (b.blockType === "settlement") {
        const data = b.data as AvecClimat & { siteId?: string };
        return data.siteId ? { ...b, data: sousSonFront(data, fronts.get(data.siteId)) } : b;
      }
      return b;
    }),
  };
}
