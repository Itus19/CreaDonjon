import { bandTierFor, BAND_TIERS, type BandTier } from "./bands";
import type { RelationshipAxisKey } from "./keys";

/**
 * V4-22 — La disposition d'un PNJ à parler au personnage
 * (`specs/module-joueur-et-solo.md` §B4.4), d'après ce qu'il RESSENT, jamais
 * d'après sa façade. V4-228 lit la même.
 *
 * Module PUR.
 */
export type Disposition = "fermee" | "reservee" | "neutre" | "ouverte" | "acquise";

const rang = (b: BandTier) => BAND_TIERS.indexOf(b);

export function dispositionEnvers(ressenti: Partial<Record<RelationshipAxisKey, number>>): Disposition {
  const amitie = rang(bandTierFor(ressenti.friendship_hostility ?? 0));
  const confiance = rang(bandTierFor(ressenti.trust_distrust ?? 0));
  const pire = Math.min(amitie, confiance);
  if (pire <= rang("strong_neg")) return "fermee";
  if (pire <= rang("slight_neg")) return "reservee";
  if (pire >= rang("strong_pos")) return "acquise";
  return pire >= rang("slight_pos") ? "ouverte" : "neutre";
}
