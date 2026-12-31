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

/**
 * V4-183 — ce qu'une étude réussie apprend d'un monstre sans fiche du wiki
 * (un monstre du ruleset, à la table), en mots : les facettes découvertes
 * (`facetsRevealedByCheck` : `trait:i`, `action:i`, `ac`, `hp`) lues sur son
 * bloc de stats. `null` : rien d'appris.
 */
export function ceQuOnApprend(facettes: readonly string[], monstre: { traits: readonly string[]; actions: readonly string[]; ac: number | null; hp: number | null; /** V5-46 : ses défenses en mots (`defensesEnMots`). */ defenses?: readonly string[] }): string | null {
  const indices = (prefixe: string, noms: readonly string[]) =>
    facettes.filter((f) => f.startsWith(`${prefixe}:`)).flatMap((f) => {
      const nom = noms[Number(f.slice(prefixe.length + 1))];
      return nom ? [nom] : [];
    });
  const traits = indices("trait", monstre.traits);
  const actions = indices("action", monstre.actions);
  const morceaux = [
    ...(traits.length > 0 ? [`traits : ${traits.join(", ")}`] : []),
    ...(actions.length > 0 ? [`actions : ${actions.join(", ")}`] : []),
    ...(facettes.includes("ac") && monstre.ac !== null ? [`CA ${monstre.ac}`] : []),
    ...(facettes.includes("hp") && monstre.hp !== null ? [`${monstre.hp} PV`] : []),
    ...(facettes.includes("defenses") && monstre.defenses ? (monstre.defenses.length > 0 ? monstre.defenses : ["ni immunité, ni résistance, ni vulnérabilité"]) : []),
  ];
  return morceaux.length > 0 ? morceaux.join(" ; ") : null;
}
