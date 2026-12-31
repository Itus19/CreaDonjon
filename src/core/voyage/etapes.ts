import type { TronconDeVoyage, Voyage } from "./etat";
import type { SettlementClimate } from "../weather/climate";
import { climatsDuLien } from "../worldgen/climatDeLaCarte";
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
export function etapesInverses(t: Pick<TronconDeVoyage, "etapes" | "km">): Pick<TronconDeVoyage, "etapes"> {
  const etapes = t.etapes;
  if (!etapes) return {};
  return { etapes: etapes.map((e, k) => ({ ...e, km: Math.max(0, Math.round((t.km - (etapes[k + 1]?.km ?? t.km)) * 10) / 10) })).reverse() };
}

/** Le voyage, chaque tronçon sachant les pays qu'il traverse ; ceux qui les savent déjà ne changent pas. */
export function avecSesEtapes(voyage: Voyage, geometrie: MapGeometryBlockData): Voyage {
  return {
    ...voyage,
    troncons: voyage.troncons.map((t) => {
      const etapes = t.etapes ? null : climatsDuLien(geometrie, t);
      return etapes ? { ...t, etapes } : t;
    }),
  };
}
