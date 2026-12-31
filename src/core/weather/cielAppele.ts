import { z } from "zod";
import type { Weather } from "./weather";

/**
 * V5-40 (`specs/regles-sans-classes.md` §7.6) — commander au ciel : un sort
 * pose un temps sur un lieu, pour une durée. La météo reste une fonction pure ;
 * le ciel appelé la recouvre le temps qu'il tient, puis elle reprend où elle
 * en serait. Module PUR.
 */
export const CIELS = ["clear", "rain", "fog", "storm"] as const;
export type Ciel = (typeof CIELS)[number];

export const zCielAppele = z.object({
  ciel: z.enum(CIELS),
  /** Le lieu où il a été appelé : lui, sa ville et ce qu'elle contient. */
  lieuId: z.string().min(1).max(80),
  /** Jusqu'à quand, en minutes de l'horloge de la scène. */
  jusquA: z.number().nonnegative(),
  lanceurId: z.string().min(1).max(80),
  sortCle: z.string().min(1).max(120),
  concentration: z.boolean(),
});
export type CielAppele = z.infer<typeof zCielAppele>;

/** Tombe-t-il ici ? Le même lieu, un lieu de cette ville, ou la ville de ce lieu. `parentDe` : le lieu qui contient chacun. */
export function cielIci(c: Pick<CielAppele, "lieuId">, lieuId: string, parentDe: (id: string) => string | null, estUneVille: (id: string) => boolean): boolean {
  if (c.lieuId === lieuId) return true;
  const [la, ici] = [parentDe(c.lieuId), parentDe(lieuId)];
  if (la === lieuId && estUneVille(lieuId)) return true;
  return ici !== null && estUneVille(ici) && (ici === c.lieuId || ici === la);
}

const GEL = 0;
/** Le temps qu'il fait sous un ciel appelé : la température et la saison restent celles du jour. */
export function sousLeCiel(w: Weather, ciel: Ciel): Weather {
  if (ciel === "clear") return { ...w, sky: "clear", precipitation: "none", fog: false };
  if (ciel === "fog") {
    const calme = { ...w, sky: "overcast" as const, precipitation: "none" as const, wind: "calm" as const, fog: true };
    delete calme.windFrom;
    return calme;
  }
  // Il ne pleut pas quand il gèle : la pluie appelée tombe en neige.
  const pluie = w.temperatureC < GEL ? "snow" : ciel === "storm" ? "thunderstorm" : "rain";
  return { ...w, sky: "overcast", precipitation: pluie, fog: false, ...(ciel === "storm" ? { wind: "gale" as const } : {}) };
}
