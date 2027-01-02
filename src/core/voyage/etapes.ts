import type { TronconDeVoyage, Voyage } from "./etat";
import type { SettlementClimate } from "../weather/climate";
import { climatsDuLien, guesDuLien } from "../worldgen/climatDeLaCarte";
import { ouvragesDuLien } from "./ouvrages";
import { frontDuPoint } from "../worldgen/frontsDeLaCarte";
import { zFront, type Front } from "../weather/front";
import type { MapGeometryBlockData } from "../schemas/blocks/mapGeometry";

/**
 * V5-9 — les pays qu'un voyage traverse : le climat et le biome de l'endroit
 * exact, lus une fois de la carte et figés dans le tronçon. Fonctions pures.
 */
export type EtapeDuTroncon = NonNullable<TronconDeVoyage["etapes"]>[number];

/** Le pays où l'on est, après tant de km sur le tronçon ; `null` quand la carte ne le dit pas. */
export function etapeDuTroncon(t: Pick<TronconDeVoyage, "etapes">, kmFaits: number): EtapeDuTroncon | null {
  return t.etapes?.findLast((e) => e.km <= kmFaits) ?? t.etapes?.[0] ?? null;
}

/** Le climat de l'endroit, avec ce que l'histoire laisse au présent de la ville proche (siècle froid, sécheresse en cours). */
export function climatDeLEtape(etape: EtapeDuTroncon, ville: { anomaly_c?: unknown; drought?: unknown } | undefined): SettlementClimate {
  return {
    ...etape.climate,
    ...(typeof ville?.anomaly_c === "number" ? { anomaly_c: ville.anomaly_c } : {}),
    ...(typeof ville?.drought === "boolean" ? { drought: ville.drought } : {}),
  };
}

/** Les étapes d'un tronçon pris dans l'autre sens : chacune commence où elle finissait. */
export function etapesInverses(t: Pick<TronconDeVoyage, "etapes" | "gues" | "ouvrages" | "km">): Pick<TronconDeVoyage, "etapes" | "gues" | "ouvrages"> {
  const etapes = t.etapes;
  const aLEnvers = (km: number) => Math.max(0, Math.round((t.km - km) * 10) / 10);
  const gues = { ...(t.gues ? { gues: t.gues.map(aLEnvers).reverse() } : {}), ...(t.ouvrages ? { ouvrages: t.ouvrages.map((o) => ({ ...o, km: aLEnvers(o.km) })).reverse() } : {}) };
  if (!etapes) return gues;
  return { ...gues, etapes: etapes.map((e, k) => ({ ...e, km: Math.max(0, Math.round((t.km - (etapes[k + 1]?.km ?? t.km)) * 10) / 10) })).reverse() };
}

/** Le voyage, chaque tronçon sachant les pays qu'il traverse ; ceux qui les savent déjà ne changent pas. */
export function avecSesEtapes(voyage: Voyage, geometrie: MapGeometryBlockData): Voyage {
  return {
    ...voyage,
    troncons: voyage.troncons.map((t) => {
      const etapes = t.etapes ? null : climatsDuLien(geometrie, t);
      if (!etapes) return t;
      // V5-15 : sous les fronts du monde, chaque pays a son versant ; un sentier, ses gués.
      const { seed } = frontDe(t.ciel?.from.climate) ?? {};
      const gues = t.kind === "trail" ? guesDuLien(geometrie, t) : [];
      const ouvrages = ouvragesDuLien(geometrie, t);
      return {
        ...t,
        etapes: etapes.map(({ point, ...e }) => {
          const front = seed === undefined ? null : frontDuPoint(geometrie, point, seed);
          return front ? { ...e, climate: { ...e.climate, front } } : e;
        }),
        ...(gues.length > 0 ? { gues } : {}),
        ...(ouvrages.length > 0 ? { ouvrages } : {}),
      };
    }),
  };
}

const frontDe = (climat: Record<string, unknown> | undefined): Front | undefined => zFront.safeParse(climat?.front).data;

/**
 * V3.2-228 — le ciel d'un endroit du tronçon : la graine est celle de la ville
 * la plus proche (en approchant, on marche sous le ciel qu'on y trouvera).
 * V5-9 : le biome et le climat sont ceux de l'endroit quand la carte les dit,
 * avec l'écart que l'histoire laisse à cette ville. V5-15 : sous les fronts du
 * monde, on avance d'une ville à l'autre, et le ciel avec.
 */
export function cielDuTroncon(t: Pick<TronconDeVoyage, "ciel" | "etapes" | "km">, kmFaits: number): { biome: string; climate?: Record<string, unknown>; seed: number } | null {
  if (!t.ciel) return null;
  const { from, to } = t.ciel;
  const ville = kmFaits < t.km / 2 ? from : to;
  const etape = etapeDuTroncon(t, kmFaits);
  const ciel = etape ? { biome: etape.biome, climate: climatDeLEtape(etape, ville.climate), seed: ville.seed } : ville;
  const [a, b] = [frontDe(from.climate), frontDe(to.climate)];
  if (!a || !b) return ciel;
  const part = Math.min(1, Math.max(0, kmFaits / t.km));
  const front: Front = { ...(frontDe(ciel.climate) ?? (ville === from ? a : b)), x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part };
  return { ...ciel, climate: { ...ciel.climate, front } };
}

/** Le cap d'un tronçon, en degrés (0 au nord, 90 à l'est) ; `null` si la carte ne place pas ses deux bouts. */
export function capDuTroncon(t: Pick<TronconDeVoyage, "ciel">): number | null {
  const [a, b] = [frontDe(t.ciel?.from.climate), frontDe(t.ciel?.to.climate)];
  return a && b ? ((Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI + 360) % 360 : null;
}
