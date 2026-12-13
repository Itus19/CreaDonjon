import type { Skill } from "./abilities";
import { ACTIONS_SRD } from "./actionsSrd";

/**
 * V4-90 — L'action Étude (SRD 5.2.1, glossaire « Étude », table « Domaines
 * de savoir ») en fonctions PURES. Le moteur choisit la compétence (ADR
 * 0104) : pour une créature, celle de son type ; un test réussi complète sa
 * fiche découverte (`facetsRevealedByCheck`, côté serveur).
 */

export const COMPETENCES_D_ETUDE: readonly Skill[] = ACTIONS_SRD.etudier.domaines.map((d) => d.competence);

/** La compétence qui sait quelque chose de ce type de créature (clé du SRD : `undead`, `beast`) ; `null` : aucun domaine ne le couvre. */
export function competencePourLaCreature(typeDeCreature: string | null): Skill | null {
  if (!typeDeCreature) return null;
  return ACTIONS_SRD.etudier.domaines.find((d) => d.types.includes(typeDeCreature))?.competence ?? null;
}

/**
 * Étudier une créature avec une compétence de savoir : la bonne, celle de
 * son type, remplace la compétence demandée (le moteur choisit). Rend la
 * compétence à tester et si elle a été changée ; `null` : pas une étude
 * (compétence hors domaines, ou type inconnu de la table).
 */
export function etudeDeLaCreature(p: { demandee: Skill; typeDeCreature: string | null }): { competence: Skill; changee: boolean } | null {
  if (!COMPETENCES_D_ETUDE.includes(p.demandee)) return null;
  const juste = competencePourLaCreature(p.typeDeCreature);
  if (!juste) return null;
  return { competence: juste, changee: juste !== p.demandee };
}
