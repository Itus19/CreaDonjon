import { conditionDeTechnique, sourceDeTechnique, type TechniqueAtteinte } from "./competences";
import type { Modifier, ResolvedFeature } from "./sheet";

/**
 * V5-22 (`specs/regles-sans-classes.md` §2.6) — une aptitude du ruleset
 * rattachée aux compétences qui la donnent, sans toucher à sa fiche (règle
 * 18). Ses modificateurs ne valent qu'avec l'arme (ou le bouclier) de la
 * compétence ; donnée par plusieurs armes, elle se joue une fois, et chaque
 * compétence garde ses propres nombres. Module PUR.
 *
 * `donnees` : le palier le plus haut d'abord, celui que lisent ses formules.
 */
export function techniqueEnAptitudes(aptitude: ResolvedFeature, donnees: readonly TechniqueAtteinte[]): Record<string, ResolvedFeature> {
  const [premiere, ...autres] = donnees;
  if (!premiere) return { [aptitude.key]: aptitude };
  const liee = (t: TechniqueAtteinte): Modifier[] =>
    aptitude.modifiers.map((m) => {
      const when = conditionDeTechnique(m.when, [t]);
      return when ? { ...m, when } : m;
    });
  const colonnes = (t: TechniqueAtteinte) => (t.columns ? { columns: t.columns } : {});
  const { activation } = aptitude;
  const enAction = activation
    ? {
        activation: {
          ...activation,
          activations: activation.activations.map((a) => {
            const when = conditionDeTechnique(a.when, donnees);
            return when ? { ...a, when } : a;
          }),
        },
      }
    : {};
  const rendues: Record<string, ResolvedFeature> = { [aptitude.key]: { ...aptitude, ...enAction, ...colonnes(premiere), modifiers: liee(premiere) } };
  // Sans arme liée, le palier le plus haut dit tout ; avec, chaque arme garde le sien.
  if (premiere.avec !== "arme" || aptitude.modifiers.length === 0) return rendues;
  for (const t of autres) {
    const key = `${aptitude.key}@${t.skill}`;
    rendues[key] = { key, label: aptitude.label, source: sourceDeTechnique(t), modifiers: liee(t), ...colonnes(t) };
  }
  return rendues;
}
