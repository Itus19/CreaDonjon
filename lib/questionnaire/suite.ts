import { z } from "zod";

/**
 * V3.2-36, V3.2-133 — où mène le questionnaire de psyché une fois appliqué ou
 * passé. Une liste fermée, jamais une adresse reçue telle quelle (pas de
 * redirection ouverte) :
 * - `ouverture` : la scène d'ouverture d'une partie solo ;
 * - `joueur` : l'onglet Personnage joueur, après une création hors solo ;
 * - `fiche` : la fiche du personnage (création par le MJ, ou questionnaire relancé depuis la fiche).
 */
export const zSuiteQuestionnaire = z.enum(["ouverture", "joueur", "fiche"]);
export type SuiteQuestionnaire = z.infer<typeof zSuiteQuestionnaire>;

/** Lit `?suite=` sans jamais échouer : une valeur inconnue mène à la fiche. */
export function lireSuite(brut: string | undefined): SuiteQuestionnaire {
  const lu = zSuiteQuestionnaire.safeParse(brut);
  return lu.success ? lu.data : "fiche";
}

export function destinationApresQuestionnaire(worldSlug: string, entitySlug: string, suite: SuiteQuestionnaire): string {
  if (suite === "ouverture") return `/m/${worldSlug}/joueur/ouverture`;
  if (suite === "joueur") return `/m/${worldSlug}/joueur`;
  return `/m/${worldSlug}/f/${entitySlug}`;
}
