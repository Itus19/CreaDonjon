import type { HistorySummary } from "../schemas/blocks/historySummary";
import type { AbstractWorld } from "../worldgen/world";
import { commerceDuMonde } from "./prix";
import { moyenneDesVivres } from "./services";

/**
 * V4-349 — le résumé avec ce que valent les vivres dans chaque ville, pour que la
 * condition des gens se lise sur la seule page de leur ville. À refaire quand le
 * présent change (la fin de l'histoire, une saison, une année). Sans le réglage,
 * le résumé tel quel.
 */
export function avecLesVivres(world: AbstractWorld, resume: HistorySummary): HistorySummary {
  const services = resume.present?.services;
  if (!resume.present || !services) return resume;
  const commerce = commerceDuMonde(world, resume);
  return {
    ...resume,
    present: {
      ...resume.present,
      services: services.map(([siteId, richesse, , journee, qualifie, ...murs]) => {
        const marche = commerce.marche(siteId);
        return [siteId, richesse, marche ? Math.round(100 * moyenneDesVivres(marche)) : 100, journee, qualifie, ...murs];
      }),
    },
  };
}
