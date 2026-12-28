import type { Forme } from "@/src/core/rules/tamisDuPresent";

/**
 * V4-222 — Ce qui amène un fil du tamis au personnage, en fait établi du tour.
 * La phrase est celle du fait simulé, sans rien y ajouter ; la forme dit
 * seulement comment il l'apprend. Une rumeur venue d'ailleurs dit déjà d'où elle vient.
 */
export const FIL_MONTRE_FR: Record<Exclude<Forme, "demande">, (phrase: string, ailleurs: boolean) => string> = {
  rumeur: (phrase, ailleurs) => (ailleurs ? phrase : `On en parle autour du personnage, qui l'entend sans l'avoir vu : « ${phrase} »`),
  evenement: (phrase) => phrase,
  detail: (phrase) => `En ville, cela se remarque encore : ${phrase}`,
};
