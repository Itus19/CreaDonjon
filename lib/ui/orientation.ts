/**
 * V3.2-65 — noyau pur des pastilles d'orientation : toucher un genre l'ajoute
 * ou le retire. Partir de « Non précisée » (`null`) ou de « Personne » (`[]`)
 * donne ce seul genre ; retirer le dernier revient à « Personne ».
 */

import { ATTRACTION_GENDERS, type AttractionGender } from "@/src/core/psyche/orientation";

export function basculerGenre(genres: readonly AttractionGender[] | null, genre: AttractionGender): AttractionGender[] {
  const actuels = genres ?? [];
  const suivant = actuels.includes(genre) ? actuels.filter((g) => g !== genre) : [...actuels, genre];
  return ATTRACTION_GENDERS.filter((g) => suivant.includes(g));
}
